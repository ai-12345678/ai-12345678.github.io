# 从一个限流引发的思考-大模型推理附录

[← 返回正文《从一个限流引发的思考-大模型推理》](llm-inference-rate-limiting.html)

本附录收录大模型推理网关的限流压测方法、Redis Lua 脚本、故障恢复说明和历史对照数据。压测中的推理时长为模拟值，判断延迟包含客户端排队时间。

## 目录

1. [压测环境、统计口径与各轮波动](#benchmark)
2. [QPS 限流脚本 · gcra.lua](#gcra)
3. [自愈并发租约脚本 · lease.lua](#lease)
4. [并发上报与纠偏脚本 · report_status.lua、refresh_total.lua](#reporting)
5. [主从切换、上报中断与容量估算](#recovery)
6. [历史对照 · 未启用纠偏锁的异步上报测试](#history)

<a id="benchmark"></a>

## 一、压测环境、统计口径与各轮波动

Redis 7.4.12 和压测进程共用 4 个逻辑 CPU，使用本机 TCP，关闭 AOF 和定时快照。同一连接串行收发，未启用流水线。实验未运行推理模型，也未模拟跨机网络。

### QPS 限流

- 吞吐测试每次判断执行一条 `EVALSHA`。每种方案每轮预热 2 万次，计时 10 万次，实测 QPS 按完成次数除以计时秒数计算。桶容量为 1 万。五轮轮换方案顺序，Hash 令牌桶有两轮快于 GCRA。
- 定速测试每轮预热 3 秒，按计划每 50 μs 发起一次判断。限额为 2 万 QPS，突发容量为 200。
- 模拟时钟验证复用业务配置，只替换脚本取时逻辑。各组开始时清空测试键，在 `[0, 1 秒)` 内按预定时间戳发起判断，单次消耗一个额度。结果用于验证放行规则，不用于衡量吞吐或判断延迟。

### 并发限流

- 每个 Pod 一条长连接。2 秒推理组每轮预热 4 秒、采样 10 秒，轮换测试顺序。10 秒推理组预热 11 秒、采样 20 秒。两组每秒均计划发起 2 万次请求，不执行 GCRA。
- 计数器、SET 和 ZSET 使用 Lua 原子申请，释放分别执行 `DECR`、`SREM` 和 `ZREM`。ZSET 租约 30 秒，实验中无需续租。异步方案有一个独立连接负责纠偏。10 秒推理组发起 200 次纠偏，95 次因未获得锁而跳过，仍计入调用量。
- 放行 QPS 按采样期内获准的请求数除以采样秒数计算。并发数由放行时刻和模拟结束时刻还原。Redis 调用量按窗口内计划触发的命令计算，Lua 内部命令不重复计入。
- 单名额实验使用改造前的并发脚本，省略释放或后续上报。30.2 秒和 10.2 秒是检查时刻，配置的租约和字段有效期分别为 30 秒和 10 秒。
- 双 Pod 恢复放行实验中，A 上报后 10 ms 释放一个名额，B 每轮比 A 早 10 ms 上报。500 ms 和 100 ms 两种上报周期各测五轮，取中位数。

### 自愈改造功能验证

- 使用本机 Redis 7.2.7，通过 Unix Socket 连接，关闭持久化。租约缩短为 300 ms，并发上限为 2，用 `DEL` 模拟记录丢失。只验证返回值和集合内容，未测吞吐和延迟。

### 2 秒推理的判断 P99

从计划到达算到放行或拒绝，计入客户端调度、排队及必要的 Redis 往返，覆盖采样期内计划发起的所有请求，包括窗口结束后才返回的结果。各轮波动较大，无法据此判断 Lua 脚本自身的执行耗时。

| 方案 | 第 1 轮 | 第 2 轮 | 第 3 轮 | 三轮范围 |
|---|---:|---:|---:|---:|
| Redis 计数器 | 463.87 ms | 285.56 ms | 69.69 ms | 69.69～463.87 ms |
| SET | 109.53 ms | 109.19 ms | 435.88 ms | 109.19～435.88 ms |
| ZSET 租约 | 130.90 ms | 393.73 ms | 39.91 ms | 39.91～393.73 ms |
| Pod 异步上报 | 9.29 ms | 2.49 ms | 4.35 ms | 2.49～9.29 ms |

<a id="gcra"></a>

## 二、QPS 限流脚本 · gcra.lua

参数依次为持续放行速率与突发容量。示例使用每秒 2 万次、容量 200 的业务配额。

```bash
redis-cli --eval gcra.lua 'fc:{t42:llm}:tat' , 20000 200
```

```lua
-- KEYS[1] 保存该配额的预计补满时间（TAT），单位为微秒。
-- ARGV[1] 为每秒补充的令牌数，ARGV[2] 为桶容量，包含首个请求消耗的令牌。
-- 返回 1 表示放行，返回 -1 表示超过速率限制。

-- 校验速率和桶容量。速率必须能整除 1,000,000，确保补充间隔为整数微秒。
local rate, burst = tonumber(ARGV[1]), tonumber(ARGV[2])
if not rate or rate < 1 or rate > 1000000 or rate ~= math.floor(rate) or 1000000 % rate ~= 0
    or not burst or burst < 1 or burst > 1000000 or burst ~= math.floor(burst) then
    return redis.error_reply('invalid limiter parameters')
end

-- step 为补充一个令牌的间隔，horizon 为空桶补满所需的时间。
-- 当速率为 20,000 QPS、容量为 200 时，两者分别为 50 微秒和 10 毫秒。
local step = 1000000 / rate
local horizon = burst * step

-- 统一使用 Redis 服务器时间，将秒和微秒合并为微秒时间戳。
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000000 + tonumber(t[2])

-- 读取预计补满时间。若键不存在或已到补满时间，则按满桶计算。
local tat = redis.call('GET', KEYS[1])
if tat and not tonumber(tat) then return redis.error_reply('invalid GCRA key state') end

-- 试算扣减后的补满时间。若所需时长超过空桶补满时长，说明令牌不足，直接拒绝。
local next_tat = math.max(now, tonumber(tat) or now) + step
if next_tat > now + horizon then return -1 end

-- 仅在放行时更新时间戳。键的有效期至少为 1 秒，且要覆盖空桶补满所需的时间。
redis.call('SET', KEYS[1], string.format('%.0f', next_tat), 'PX', math.max(1000, math.ceil(horizon/1000)+1))
return 1
```

返回 `1` 放行，`-1` 拒绝。明确收到 `NOSCRIPT` 时可重载后执行。网络超时后无法判断是否已扣减，重试最多多扣一次，额度 50 μs 后自动补回。

<a id="lease"></a>

## 三、自愈并发租约脚本 · lease.lua

适用于 Redis 6.2 及以上版本。一个脚本提供申请、批量续租和释放三种操作，同一配额的键使用相同的哈希标签。时间统一取 Redis 服务器时间，不依赖各 Pod 时钟。

```bash
# 申请：上限 10 万，租约 15 秒
redis-cli --eval lease.lua 'cc:{t42:llm}:leases' , acquire 100000 15000 req-001
# 批量续租：本 Pod 全部在途请求 ID
redis-cli --eval lease.lua 'cc:{t42:llm}:leases' , renew 100000 15000 req-001 req-002
# 释放
redis-cli --eval lease.lua 'cc:{t42:llm}:leases' , release req-001
```

```lua
-- KEYS[1]：并发租约 ZSET，成员为推理请求 ID，分数为租约到期时间（毫秒）。
-- ARGV[1]：acquire | renew | release
--   acquire  ARGV[2]=并发上限  ARGV[3]=租约毫秒  ARGV[4]=请求 ID
--   renew    ARGV[2]=并发上限  ARGV[3]=租约毫秒  ARGV[4..]=本 Pod 全部在途请求 ID
--   release  ARGV[2..]=请求 ID
local key, op = KEYS[1], ARGV[1]
if #KEYS ~= 1 or key == '' then return redis.error_reply('invalid key') end

local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)

-- 每次调用顺带分批清理过期租约，旧成员不会长期占用内存。
local stale = redis.call('ZRANGEBYSCORE', key, '-inf', now, 'LIMIT', 0, 200)
if #stale > 0 then redis.call('ZREM', key, unpack(stale)) end

if op == 'release' then
    if #ARGV < 2 then return redis.error_reply('missing request id') end
    -- ZREM 天然幂等，释放响应丢失后可以按原 ID 放心重试。
    return redis.call('ZREM', key, unpack(ARGV, 2))
end

local limit, lease = tonumber(ARGV[2]), tonumber(ARGV[3])
if not limit or limit < 1 or limit % 1 ~= 0 or not lease or lease < 1 or lease % 1 ~= 0 then
    return redis.error_reply('invalid limit or lease')
end
local deadline = now + lease
-- 只统计未到期的租约；超出单次清理上限的过期成员不计入。
local active = redis.call('ZCOUNT', key, '(' .. now, '+inf')

local function alive(id)
    local score = tonumber(redis.call('ZSCORE', key, id))
    return score and score > now
end

if op == 'acquire' then
    local id = ARGV[4]
    if not id or id == '' then return redis.error_reply('missing request id') end
    if alive(id) then
        -- 同一 ID 重试：超时后客户端不确定是否占位成功，重发不会多占名额。
        redis.call('ZADD', key, deadline, id)
        return {1, active}
    end
    if active >= limit then return {0, active} end
    redis.call('ZADD', key, deadline, id)
    redis.call('PEXPIRE', key, lease * 2)
    return {1, active + 1}
elseif op == 'renew' then
    local rejected = {}
    for i = 4, #ARGV do
        local id = ARGV[i]
        if alive(id) then
            redis.call('ZADD', key, deadline, id)
        elseif active < limit then
            -- 记录丢失（主从切换、误删）或续租迟到：还有名额就补回，计数自动对齐实际在途量。
            redis.call('ZADD', key, deadline, id)
            active = active + 1
        else
            -- 名额已被他人占用：交由调用方取消这次推理，避免超过上限。
            redis.call('ZREM', key, id)
            rejected[#rejected + 1] = id
        end
    end
    if #ARGV >= 4 then redis.call('PEXPIRE', key, lease * 2) end
    return {active, rejected}
end
return redis.error_reply('unknown op')
```

- `acquire` 返回 `{1, 在途数}` 放行，`{0, 在途数}` 拒绝。超时后用同一请求 ID 重试即可。
- `renew` 返回 `{在途数, 被拒绝的 ID 列表}`。列表中的请求必须立即取消推理。
- `release` 返回实际删除的成员数，重复调用返回 0。
- 单次续租携带的 ID 过多会延长 Lua 执行时间，建议按批拆分，例如每次不超过 1,000 个。

<a id="reporting"></a>

## 四、并发上报与纠偏脚本 · report_status.lua、refresh_total.lua

以下脚本使用 Redis 7.4 及以上版本。Redis Cluster 中，同一配额的键使用相同的 `{t42:llm}` 标签，确保落在同一哈希槽。

### report_status.lua

同一配额下，每个 Pod 使用唯一标识并串行上报，避免旧值覆盖新值。上报值取本地登记表的大小。明细字段的有效期为 10 秒。总数缓存缺失时，脚本临时汇总所有有效明细并返回结果，由下一轮纠偏重建缓存。

```bash
redis-cli --eval report_status.lua 'fc:{t42:llm}:pods' 'fc:{t42:llm}:total' , pod-a 60 100
```

```lua
-- KEYS：保存每个 POD 并发数的 key，当前并发总数。ARGV: Pod 名称、本机并发、并发上限。
local counts_key, total_key = KEYS[1], KEYS[2]  -- Hash 保存各 Pod 的明细，String 缓存总数
local pod_name, active, limit = ARGV[1], tonumber(ARGV[2]), tonumber(ARGV[3])  -- 并发数和上限转为数值

if #KEYS ~= 2 or counts_key == total_key or not pod_name or pod_name == ''  -- 参数合法性校验
    or not active or active < 0 or active > 1e8 or active % 1 ~= 0  -- 本机并发允许为 0，必须是整数
    or not limit or limit < 1 or limit > 1e8 or limit % 1 ~= 0 then  -- 并发上限必须是正整数
    return redis.error_reply('invalid snapshot or limit')  -- 参数无效，直接返回，不修改 Redis
end

-- 先读旧值再覆盖。首次上报或字段已过期时，本 Pod 的旧值按 0 计算。
local previous = tonumber(redis.call('HGET', counts_key, pod_name)) or 0
local total = tonumber(redis.call('GET', total_key))  -- 读取更新前的总并发，缓存失效时为 nil

-- 每轮上报当前绝对值。即使并发没变，也要重新设置这个 Pod 的 10 秒过期时间。
redis.call('HSET', counts_key, pod_name, active)
redis.call('HEXPIRE', counts_key, 10, 'FIELDS', 1, pod_name)  -- 只让本 Pod 的字段过期

if total and total >= previous then  -- 缓存存在，且总数足以扣除本 Pod 的旧值
    total = total - previous + active  -- 先减旧值再加新值，重复上报相同数值不会累加
    -- 保留原到期时间，避免纠偏任务停止后，普通上报一直给总数缓存续期。
    redis.call('SET', total_key, total, 'KEEPTTL')
else
    -- 缓存缺失或总数小于本 Pod 的旧值时，无法按差量更新。
    if total then redis.call('DEL', total_key) end  -- 删除异常总数，防止准入继续使用
    total = 0  -- 从零开始，累加所有未过期 Pod 的最新并发，包含本次上报
    for _, count in ipairs(redis.call('HVALS', counts_key)) do total = total + tonumber(count) end
    -- 本次求和只用于返回，由独立纠偏任务恢复总数缓存。
end

-- 第一个值为 1 表示已达上限，0 表示未满。第二个值是更新后的总并发。
return {total >= limit and 1 or 0, total}
```

### refresh_total.lua

多个 Pod 参与纠偏时，每个配额选 2～3 个候选 Pod，每 100 ms 错峰尝试。抢到锁的实例重算总数，其余返回 `-1`，跳过本轮。锁减少重复扫描，所有抢锁请求仍计入 Redis 调用量。150 条连接同时尝试的功能测试中，1 次重算，149 次跳过。候选 Pod 下线后，其余候选继续抢锁，纠偏不会中断。

```bash
redis-cli --eval refresh_total.lua 'fc:{t42:llm}:pods' 'fc:{t42:llm}:total' 'fc:{t42:llm}:refresh_lock'
```

```lua
-- KEYS[1] 保存每个 Pod 并发数的 Hash，KEYS[2] 缓存当前总并发，KEYS[3] 是同一配额共享的纠偏锁。
-- 无需 ARGV。返回 -1 表示本轮跳过，返回 0 或正整数表示本次重算的总并发。
local counts_key, total_key, lock_key = KEYS[1], KEYS[2], KEYS[3]

-- 参数合法性校验。三个 key 都不能为空，也不能相互覆盖。
if #KEYS ~= 3 or counts_key == '' or total_key == '' or lock_key == ''
    or counts_key == total_key or counts_key == lock_key or total_key == lock_key then
    return redis.error_reply('invalid keys')
end

-- 先抢锁再扫描。锁保留 100 毫秒后自动过期，提前释放会让其他 Pod 在同一轮重复纠偏。
if not redis.call('SET', lock_key, '1', 'NX', 'PX', 100) then
    return -1
end

-- HGETALL 依次返回 Pod 名称和并发数。从零求和，避免把旧总数中的误差带到下一轮。
local entries = redis.call('HGETALL', counts_key)
local pods, total = {}, 0
for i = 1, #entries, 2 do
    pods[#pods + 1] = entries[i]  -- 保存字段名，供下方批量查询剩余有效期
    total = total + tonumber(entries[i + 1])
end

-- 总数最多缓存 300 毫秒。如果某个 Pod 更早过期，总数也要同时失效。
local ttl_ms = 300
if #pods > 0 then
    local remaining = redis.call('HPTTL', counts_key, 'FIELDS', #pods, unpack(pods))
    for _, ms in ipairs(remaining) do
        ttl_ms = math.min(ttl_ms, ms)
    end
end

-- 空 Hash 的总数为 0。若有字段即将过期或缺少有效期，清除缓存，让上报脚本临时求和。
if ttl_ms > 0 then
    redis.call('SET', total_key, total, 'PX', ttl_ms)
else
    redis.call('DEL', total_key)
end
return total
```

<a id="recovery"></a>

## 五、主从切换、上报中断与容量估算

### 故障恢复

重算只能修正总数。假设主从切换后，Redis 中 A、B 分别为 60 和 40，B 的实际值已降至 35。重复求和仍为 100，等 B 重新上报才能恢复到 95。重连后应丢弃积压快照，立即用本地登记表的当前大小上报，一个上报周期内即可自愈。

压测程序按最近一次“未满”回复的接收时间计算 1.5 秒有效期。即使没有收到明确的失败响应，有效期届满也停止新增，Redis 恢复后第一轮上报拿到新标记即自动恢复放行。Redis 端的 Pod 明细独立保留 10 秒，过期后可能漏计仍在生成的请求，因此推理侧必须设置超时，保证失联 Pod 的请求最终会结束。

### 容量估算

以并发阈值 15 万、最多允许超出 40% 为例，可用余量为 6 万。假设达到阈值后没有请求结束，且全局速率限制持续有效，按最大发放量估算，所有 Pod 应在 `(60,000 − 200) ÷ 20,000 = 2.99` 秒内停止新增。这个时间需要从实际并发达到阈值开始测量，不能用空位恢复实验代替。

<a id="history"></a>

## 六、历史对照 · 未启用纠偏锁的异步上报测试

以下为早期独立测试，采用单个后台任务重算总数，未启用纠偏锁。150 个模拟 Pod 共享 10 万并发额度，每秒尝试 2 万次，每轮预热 11 秒、采样 20 秒，共 40 万次判断。仅用于对照不同推理耗时的影响。

| 推理耗时 | 平均并发 | 峰值并发 | 累计超限时间 | 判断 P99（含排队） |
|---|---:|---:|---:|---:|
| 5 秒 | 93,496 | 100,687 | 0.39 秒 | 2.33 ms |
| 10 秒，第 1 轮 | 99,311 | 110,004 | 9.25 秒 | 4.14 ms |
| 10 秒，第 2 轮 | 99,308 | 110,026 | 9.25 秒 | 5.64 ms |
