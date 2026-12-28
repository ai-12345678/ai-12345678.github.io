# Qwen3-1.7B 的一次预测与一次学习

[收听第 13 期并点选段落](../audio/index.html#qwen3math) · [章节文字稿](../audio/qwen3math.txt) · [学习路线](ai-dsp-algorithms-roadmap.html)

以官方文本模型 [Qwen/Qwen3-1.7B](https://huggingface.co/Qwen/Qwen3-1.7B) 为例。从“我在北”预测“京”，可以把整套计算串起来。模型怎样给“京”打分？如果分数偏低，训练怎样把这个错误传回第 1 层？

口播只用“我在北京”四个位置，笔记和梯度实验再加一个句号，便于观察第二个未来位置。为方便手算，假设“我、在、北、京、。”恰好是五个 token。实际分词可能把多个汉字合在一起。本文讲解标准因果语言建模，语音编码器、CTC 和语音合成模块不在这条计算路径中。

## 听到哪一段，可以算什么

| 音频位置 | 章节 | 跟听时可以先想一想 |
|---|---|---|
| 00:00 | 01　“京”还是“方” | 为什么选了“方”，训练仍然会扣分？ |
| 01:53 | 02　编号变成向量 | 把三个编号变成三个向量。 |
| 04:14 | 03　均方根归一化 | 用 3 和 4 手算归一化。 |
| 06:38 | 04　北的三个投影 | 给同一个“北”算出 Q、K、V。 |
| 09:07 | 05　分组、旋转与缓存 | 两头共用 KV，旋转角度解释相对位置。 |
| 12:39 | 06　加权求和为什么是七 | 用 1、2、3 份权重，把 6、3、10 算成 7。 |
| 15:10 | 07　残差与激活函数 | 两次残差之间发生了什么？ |
| 17:42 | 08　门控的两条分支 | 为什么门控输出能放大、缩小，甚至变号？ |
| 20:43 | 09　给“京”打分 | 热词加分后，“京”为何仍排第二？ |
| 23:26 | 10　从概率到误差 | 手算损失 1.609 和三个分数的梯度。 |
| 26:18 | 11　门关了还能学吗 | 门输入为零，怎样得到梯度 1.5？ |
| 30:11 | 12　梯度回到第一层 | 把注意力的 7 反传，再做一次 SGD 更新。 |

下表中的节号指本文小节，音频章号见上表。

| 可用时间 | 建议读什么 | 应该能回答什么 |
|---|---|---|
| 15 分钟 | 第 1、2 节和第 4 节的手算题 | SiLU、SwiGLU、Softmax 的区别是什么？ |
| 约 1 小时 | 第 3～5 节，运行第 7 节的小程序 | 一个 token 到底经过哪些矩阵？损失从哪里来？ |
| 再用 1～2 小时 | 第 6～8 节，复核六个实验 | 手写反向传播，验证因果掩码、共享权重与 KV 缓存 |

## 1　先记住四件事

1. **注意力在不同位置之间传递信息。** “北”所在的位置能结合前面的“我、在”，不能读取未来的“京”。
2. **前馈网络在同一位置变换特征。** 它用一条分支调节另一条分支。门分支里的激活函数叫 SiLU，整个门控组合叫 SwiGLU。
3. **残差连接让两次计算都以增量的形式加入原向量。** 这个解码块连续使用 28 次。结构相同，每块都有自己的参数。
4. **训练先评分，再求导，再更新。** 交叉熵衡量给正确答案的概率有多小，反向传播计算每个参数对损失的局部影响，优化器据此改参数。正常生成文本只走前向计算和解码。

### 从源码找到模型结构

| 位置 | 中文与工程名 | 输入怎样变成输出 | 这一步解决什么问题 |
|---|---|---|---|
| 模型入口 | 词嵌入 `model.embed_tokens` | `[B,T] → [B,T,2048]` | 把离散编号变为可计算的向量 |
| 每块 ① | 注意力前归一化 `input_layernorm` | 最后 2,048 维做 RMSNorm | 约束进入注意力分支的数值尺度 |
| 每块 ② | 查询、键、值投影 `q/k/v_proj` | 每个位置产生 16 个 Q、8 个 K、8 个 V，每头 128 维 | 将同一个输入用于匹配和取值 |
| 每块 ③ | `q_norm`、`k_norm`、RoPE | 对 Q、K 每头分别归一化，再按位置旋转 | 让匹配分数既受控又含有位置信息 |
| 每块 ④ | 分组因果自注意力、`o_proj` | 历史 V 加权求和，拼回 2,048 维并投影 | 各头从不同历史位置取回信息 |
| 每块 ⑤ | 第一次残差加法 | 原输入加注意力输出 | 保留原表示，加入上下文 |
| 每块 ⑥ | 前馈前归一化 `post_attention_layernorm` | 最后 2,048 维做 RMSNorm | 稳定前馈分支输入 |
| 每块 ⑦ | 门控前馈 `mlp` | 两路 `2048 → 6144`，SiLU 后逐元素相乘，再 `6144 → 2048` | 在单个位置组合、抑制或增强特征 |
| 每块 ⑧ | 第二次残差加法 | 第一次残差结果加前馈输出 | 作为下一块的输入 |
| 28 块之后 | 最终归一化 `model.norm`、输出头 `lm_head` | `2048 → 151936` | 给词表矩阵的每一行打分 |
| 训练或生成 | 交叉熵或解码 | 训练得到标量损失，生成选择下一个 ID | 区分学习与使用模型 |

**层号怎么读？** `model.layers.0` 是第 1 块，`model.layers.27` 是第 28 块。每块都执行 ①～⑧。第 1 块的输入是词嵌入，第 28 块的输出经过最终归一化再打分。模型配置没有规定哪一层专管语法、事实或推理。要给某层归因，需要在真实权重上做干预实验。

**符号约定**　$B$ 是批大小，$T$ 是本次完整序列中的 token 数，$D=2048$ 是隐藏宽度，$F=6144$ 是前馈中间宽度，$d=128$ 是单个注意力头宽度。公式沿用 PyTorch 的行向量习惯，`Linear(in, out)` 将权重存成 `[out,in]`，因此 $Y=XW^\top$。$\odot$ 表示对应元素相乘。公式中省略批次维。形状和顺序依据 [官方配置](https://huggingface.co/Qwen/Qwen3-1.7B/blob/main/config.json)、[技术报告第 2 节](https://arxiv.org/pdf/2505.09388#page=3) 和 [Transformers 4.51.3 源码](https://github.com/huggingface/transformers/blob/v4.51.3/src/transformers/models/qwen3/modeling_qwen3.py)。

## 2　最小术语表｜课本、论文与代码里怎么叫

表中的“名字怎么来”解释英文构词或数学含义。能对应到具体技术的名称，在文末给出代表论文。口头简称会因团队而异。各行标有对应的章节起点。大写音节提示重读，字母缩写按标注分开念，近似汉字只用来助记。

### 2.1　输入和网络结构

| 教材名与英文 | 工程叫法与英文读音 | 名字怎么来、是什么 | 在这个模型中干什么 |
|---|---|---|---|
|大语言模型 Large Language Model，LLM<br>**第 01 章 · 00:00**|大模型、语言模型<br>L-L-M，逐个念字母。全称中注意 LANG-uage 和 MOD-el 的首音节。| Language 是语言，Model 是对规律的数学表示，Large 描述规模。1.7B 中 B 指 billion，十亿 | 给定前文，估计下一项的条件分布 |
|词元 Token、分词器 Tokenizer<br>**第 02 章 · 01:53**|token、切词、编解码<br>TO-ken，TO-ken-iz-er。后者的 -izer 表示做这件事的工具。| Token 是处理的符号单位，-izer 表示做这件事的工具 | 把文本变成 ID 序列。一个汉字、一段字节或几个汉字都有可能构成 token |
|词嵌入 Embedding<br>**第 02 章 · 01:53**|embedding、查表、词向量<br>em-BED-ding，重音在 bed。| 把离散符号嵌入连续向量空间 | ID 只定位行号，真正参加乘法的是那行 2,048 个数 |
|张量 Tensor、形状 Shape<br>**第 02 章 · 01:53**|张量、维度、shape<br>TEN-sor。Shape 读一个音节，开头是 sh 音。| 工程中用有多个轴的数组组织数值 | `[B,T,D]` 的三个轴分别是在看哪条输入、哪个位置和哪项特征 |
|隐藏状态 Hidden State<br>**第 02 章 · 01:53**|hidden、隐层输出<br>HID-den state。工程里说 hidden 多指这一步的表示。| Hidden 指网络内部，State 指当前表示 | 同一个“北”出现在“北京”和“向北”中，结合不同前文后内部表示可以不同 |
|参数 Parameter、权重 Weight<br>**第 03 章 · 04:14**|参数、权重、W<br>pa-RAM-e-ter。Weight 与 wait 同音。| 参数是模型持有的可学习量，权重是其中用于变换或缩放的数 | 训练改变矩阵和归一化缩放向量。一次请求生成的隐藏状态不写回模型权重 |
|线性层 Linear Layer、投影 Projection<br>**第 04 章 · 06:38**|linear、全连接、proj<br>LIN-e-ar LAY-er，pro-JEC-tion。代码里常缩写成 proj。| 把输入沿一组学得的方向做点积。工程中的投影可以改变宽度，不要求正交 | 同一份隐藏状态，乘不同矩阵得到 Q、K、V |
|解码块 Transformer Decoder Block<br>**第 03 章 · 04:14**|一层、一个 block<br>trans-FORM-er，de-COD-er，block。口头常说第几个 block。| Transformer 是架构名。Decoder 在这里按已知前文预测后续符号，Block 是重复单元 | 一个块包括注意力和前馈两段。文本模型没有另接编码器交叉注意力 |
|残差连接 Residual Connection<br>**第 07 章 · 15:10**|残差、跳连、skip<br>re-SID-u-al con-NEC-tion，简称 residual 或 skip。| Residual 是目标输出相对输入还需补上的差量 | $x+f(x)$ 让分支只需学习改动，反向时保留一条直接传梯度的路径 |
|均方根归一化 Root Mean Square Normalization，RMSNorm<br>**第 03 章 · 04:14**|RMS 归一化、做 norm<br>R、M、S 分开读，再连读 norm。Root、mean、square 各一个音节。| Square 平方、Mean 求均值、Root 开方。用均方根衡量幅度 | 尺度过大或过小都会影响后续计算。这里不减均值，有可学习缩放 |
|前置归一化 Pre-Normalization<br>**第 03 章 · 04:14**|Pre-Norm、前置 norm<br>pre-norm，pre 读作长音 /priː/。| Pre 表示在分支主体之前做 | `post_attention_layernorm` 位于注意力之后，同时位于 MLP 之前，仍属 Pre-Norm |

### 2.2　注意力和推理

| 教材名与英文 | 工程叫法与英文读音 | 名字怎么来、是什么 | 解决的实际问题 |
|---|---|---|---|
|自注意力 Self-Attention<br>**第 04 章 · 06:38**|自注意力、attn<br>self at-TEN-tion，重音落在 ten。| Self 表示查询和被查内容来自同一序列。Attention 给不同位置分配权重 | 生成下一个 token 时可以借用前文 |
|查询 Query，Q<br>**第 04 章 · 06:38**|Q、查询向量<br>字母 Q 读 /kjuː/，Query 读 /ˈkwɪri/，也常听到 /ˈkwɪəri/。| 借用检索中的查询概念，表示当前位置如何匹配历史 | 位置“北”产生当前查询 |
|键 Key，K<br>**第 04 章 · 06:38**|K、键向量<br>字母 K 读 /keɪ/，Key 读 /kiː/。两个读音要分开。| 类似索引中用于匹配的键，参与和 Q 的点积 | 给每个允许读取的位置算相关性分数 |
|值 Value，V<br>**第 04 章 · 06:38**|V、值向量<br>字母 V 读 /viː/，Value 读 /ˈvæljuː/。| 与键配套的可读取内容 | 真正乘注意力权重再求和的是 V |
|注意力头 Attention Head<br>**第 04 章 · 06:38**|头、head<br>at-TEN-tion head，这里的 head 指并行的注意力头。| 一组并行的匹配和汇总运算 | 一个位置可同时用多种方式汇总上下文 |
|分组查询注意力 Grouped-Query Attention，GQA<br>**第 05 章 · 09:07**|分组注意力、共享 KV<br>G-Q-A，逐个念字母。Grouped 末尾的 ed 读 /t/。| Grouped 指把多个查询头编为一组，共用一套 K、V | 16 个 Q 头分成 8 组，两两共享 KV，降低缓存需求 |
|查询键归一化 Query-Key Normalization，QK-Norm<br>**第 05 章 · 09:07**|QK norm<br>Q、K 分开读，再念 norm。完整名称中的 normalization 重音在 za。| 在查询和键的每个头上分别控制幅度 | 降低点积因输入幅度异常而失稳的风险。V 不做这一步 |
|旋转位置嵌入 Rotary Position Embedding，RoPE<br>**第 05 章 · 09:07**|旋转位置编码、RoPE<br>RoPE 常读 /roʊp/，与英文 rope 同音。RO-ta-ry po-SI-tion em-BED-ding。| Rotary 意为旋转，用角度携带位置 | 让 Q、K 的点积含相对位置信息。位置和缓存偏移错位会改变结果 |
|因果掩码 Causal Mask<br>**第 06 章 · 12:39**|下三角、遮未来、mask<br>CAU-sal mask。Causal 与 casual 意思、读音都不同。| Causal 限制只能依赖当前及过去，Mask 屏蔽未来 | 训练可以整句并行，同时禁止“北”偷看后面的“京” |
|归一化指数函数 Softmax<br>**第 06 章 · 12:39**|做 softmax、转概率<br>SOFT-max。Soft 意为软，max 来自 maximum。| 硬选择只取最大项，soft 选择给各项连续权重 | 注意力沿可见位置归一化。词表端沿候选 token 归一化 |
|键值缓存 Key-Value Cache<br>**第 05 章 · 09:07**|KV、KV cache、前缀缓存中的 KV<br>K-V cache。Cache 读 /kæʃ/，与 cash 同音。前缀 prefill 读 pre-FILL，解码 decode 读 de-CODE。| Cache 指把已经算过、之后会再用的 K、V 保存起来 | Prefill 预填充处理已有前缀，Decode 逐步解码时复用历史 K、V |


### 2.3　激活和反向传播

| 教材名与英文 | 工程叫法与英文读音 | 名字怎么来、是什么 | 解决的实际问题 |
|---|---|---|---|
|前馈网络 Feed-Forward Network，FFN<br>**第 07 章 · 15:10**|FFN、MLP<br>F-F-N 和 M-L-P 都逐个字母读。Feed forward，per-CEP-tron。| Feed-forward 表示沿计算方向逐步变换。MLP 是 Multi-Layer Perceptron，多层感知机 | 这里两种叫法都指每个位置上共享参数的门控前馈模块 |
|激活函数 Activation Function<br>**第 07 章 · 15:10**|激活、act、非线性<br>ac-ti-VA-tion FUNC-tion。代码里的 act 是简写。| 将神经元收到的输入变成响应。中间响应数值也常被叫作 activation | 引入弯曲的输入输出关系。单纯串联线性变换仍可合并为一次线性变换 |
|逻辑函数 Logistic Sigmoid<br>**第 08 章 · 17:42**|sigmoid、S 形函数<br>lo-GIS-tic SIG-moid。Sigmoid 的末尾与 void 押韵。| Sigmoid 描述 S 形曲线。这里特指 $1/(1+e^{-x})$ | 给输入生成 0 到 1 之间的平滑系数 |
|Sigmoid 加权线性单元 Sigmoid Linear Unit，SiLU<br>**第 08 章 · 17:42**|SiLU、Swish<br>SiLU 常连读近似“西露”，也可拼读。SIG-moid LIN-e-ar U-nit。| 早期论文称 Sigmoid-weighted Linear Unit。用输入自己的 sigmoid 值乘输入，等同于 $\beta=1$ 的 Swish | 为门分支提供平滑的非线性，允许部分负值通过 |
|门控线性单元 Gated Linear Unit，GLU<br>**第 08 章 · 17:42**|门控、gate<br>G-L-U 逐个字母念。GA-ted 表示带门控的。| Gate 是门，一条分支调节另一条分支。经典 GLU 的门用 sigmoid | 让每个通道传递多少内容取决于输入 |
|Swish 门控线性单元 SwiGLU<br>**第 08 章 · 17:42**|SwiGLU、门控 MLP<br>SwiGLU 常连读近似“斯威格鲁”，也可以念 Swish 加 G-L-U。团队间读法有差异。| Swi 取自 Swish，GLU 表示门控相乘的结构 | Qwen3 的 `gate_proj` 过 SiLU，再乘 `up_proj`。门值可以为负或大于 1 |
|输出头 Language Modeling Head，LM Head<br>**第 09 章 · 20:43**|语言模型头、词表投影、反嵌入<br>L 和 M 分开念，再念 head。MOD-el-ing 是“建模”。| Head 表示任务输出模块。Unembedding 表示从内部表示回到词表打分空间 | 将一个 2,048 维状态映射为 151,936 个候选分数。这里没有求逆矩阵 |
|权重共享 Weight Tying<br>**第 09 章 · 20:43**|绑权重、共享词表<br>Weight tying，后一个词念 TY-ing，动词原形是 tie。| Tying 表示两个使用位置绑定同一组参数 | 输入查表和输出打分共同训练一张表，避免重复存两份 |
|未归一化分数 Logits<br>**第 09 章 · 20:43**|原始分、logits<br>LOJ-its，通常读 /ˈloʊdʒɪts/。单数 logit。| 二分类 logit 是对数几率，多分类工程中通常指 softmax 前的分数 | 给候选加偏置时通常在此处操作。加 1 分不等于概率加 1 |
|交叉熵 Cross-Entropy，CE<br>**第 10 章 · 23:26**|CE、交叉熵损失、loss<br>Cross EN-tro-py。简称 C-E，逐个字母读。| 用预测分布给目标分布中的事件计价，信息论中来自编码长度 | 正确答案的预测概率越低，惩罚越大 |
|前向传播 Forward Propagation<br>**第 01 章 · 00:00**|前向、forward<br>FOR-ward prop-a-GA-tion，工程里常只说 forward。| 顺着依赖关系从输入计算结果 | 得到中间值、词表分数及可选损失 |
|梯度 Gradient<br>**第 10 章 · 23:26**|梯度、grad<br>GRA-di-ent。Grad 是工程简称，元音与完整单词开头略有不同。| 将损失对各分量的偏导按原形状排好 | 衡量参数微小变化对损失的一阶影响 |
|反向传播 Backpropagation，BP<br>**第 11 章 · 26:18**|反传、backward<br>Back-prop-a-GA-tion。也听得到 B-P、backprop 和 backward。| 从损失反向沿计算图应用链式法则 | 复用下游已算出的梯度，避免逐参数反复试错 |
|自动微分 Automatic Differentiation，AD<br>**第 12 章 · 30:11**|autograd、自动求导<br>Au-to-MAT-ic dif-fer-en-ti-A-tion。A-D 逐个字母念，autograd 常拆成 auto 和 grad。| 框架记录运算并组合局部导数 | `loss.backward()` 可自动计算参与求导的参数梯度 |
|优化器 Optimizer、学习率 Learning Rate<br>**第 12 章 · 30:11**|优化器、step、LR<br>OP-ti-miz-er，LEARN-ing rate。学习率缩写 L-R，随机梯度下降缩写 S-G-D。| 优化器决定如何更新参数，学习率调节更新尺度 | 用梯度修改参数。学习率过大可能让损失震荡或发散 |

## 3　正向传播｜从“北”读到前文

### 3.1　词嵌入和一个解码块

**输入示例。** 如果 1 条序列有 5 个 token，词嵌入的输出形状为 `[1,5,2048]`，每经过一个完整解码块仍是这个形状。变化的是数值和它携带的上下文。

设词表矩阵为 $E\in\mathbb R^{151936\times2048}$，第 $t$ 个 token 编号为 $i_t$，第 0 个隐藏状态为 $X^{(0)}_t=E[i_t,:]$。查表只取行，不对整数编号做加减来衡量语义。

对第 $\ell$ 块，$\ell=0,\ldots,27$，把输入记为 $X=X^{(\ell)}$。只需记这两条式子。

$$
R=X+\mathrm{Attention}_{\ell}(\mathrm{RMSNorm}_{1,\ell}(X))
$$

$$
X^{(\ell+1)}=R+\mathrm{MLP}_{\ell}(\mathrm{RMSNorm}_{2,\ell}(R))
$$

两条加法要求分支返回同样的宽度。注意力在 token 之间组合信息，MLP 在每个 token 内组合特征。MLP 输入已经含上下文，因此即使它逐位置计算，结果也会随前文变化。

### 3.2　RMSNorm 怎样把幅度拉回合适的范围

对一个长度 $n$ 的向量，$\gamma$ 是可训练的逐维缩放参数，$\epsilon=10^{-6}$。

$$
r=\sqrt{\frac{1}{n}\sum_i x_i^2+\epsilon},\qquad
\hat x=x/r,\qquad y=\gamma\odot \hat x.
$$

假设 $x=(3,4)$，$\gamma=(1,1)$，忽略极小的 $\epsilon$。均方根约为 3.536，输出约为 $(0.849,1.131)$。把输入乘 10，结果几乎不变。除以正数控制幅度并保留向量方向，后续的逐维缩放仍能改变方向。

- 块入口、前馈入口和模型末尾都对每个 token 的 2,048 维计算。
- Q、K 各自在每个头的 128 维上计算。一个块中的所有查询头共用一条 128 维的 Q 缩放向量，键头另用一条。不能把参数量再乘头数。

### 3.3　Q、K、V 从哪里来

令 $A=\mathrm{RMSNorm}_{1,\ell}(X)$。三个无偏置线性层先把同一个 $A$ 投向三组不同的方向。

$$
Q_0=AW_Q^\top,\quad K_0=AW_K^\top,\quad V=AW_V^\top.
$$

| 源码权重 | 存储形状 | 分头后形状 |
|---|---|---|
| `q_proj.weight` | `[2048,2048]` | `[B,16,T,128]` |
| `k_proj.weight` | `[1024,2048]` | `[B,8,T,128]` |
| `v_proj.weight` | `[1024,2048]` | `[B,8,T,128]` |
| `o_proj.weight` | `[2048,2048]` | 输入是拼好的 16 个头，输出 `[B,T,2048]` |

**为什么 16 个查询只需 8 份 KV？** 头号从 0 开始，查询头 $h$ 使用 KV 头 $\lfloor h/2\rfloor$。例如 Q0、Q1 都读取 K0、V0，但它们的查询向量不同，仍可产生不同的权重。共享的是被查内容，查询过程仍有 16 份。

### 3.4　QK-Norm 与 RoPE 为何要在点积之前做

先分别对 $Q_0,K_0$ 的每个头做 RMSNorm，得到 $\bar Q,\bar K$。再把每头的 128 个分量看成 64 对坐标。在选用的 Transformers 实现里，第 $j$ 维与第 $j+64$ 维配对，$j$ 从 0 到 63。位置 $t$ 的旋转角和二维变换为

$$
\theta_{t,j}=t\cdot 1000000^{-2j/128},\qquad
\begin{pmatrix}a'\\b'\end{pmatrix}
=\begin{pmatrix}\cos\theta&-\sin\theta\\\sin\theta&\cos\theta\end{pmatrix}
\begin{pmatrix}a\\b\end{pmatrix}.
$$

为什么旋转能表达相对位置？把单个向量临时写成列向量，记位置 $t$ 的旋转为 $R_t$。位置 $t$ 与 $s$ 的点积满足

$$
(R_t\bar q)^\top(R_s\bar k)=\bar q^\top R_{s-t}\bar k.
$$

两个绝对角度在点积里变成角度差。实际工程中，若使用了历史缓存却把新 token 的位置从 0 重新编号，匹配关系会改变。V 不经过这里的旋转。

### 3.5　因果注意力与第一次残差

下面的 $Q,K$ 已经做过归一化和旋转。完整前向中每个头有 $T$ 组查询和 $T$ 组键，分数矩阵的逻辑形状是 `[B,16,T,T]`。若已缓存 $T-1$ 个 token，再解码一个位置，只需 `[B,16,1,T]` 的分数。实际融合内核可以分块计算。以下公式按一个查询头及其对应的 KV 头书写。

$$
S=\frac{QK^\top}{\sqrt{128}}+M,\qquad P=\mathrm{softmax}_{\mathrm{key}}(S),\qquad C=PV.
$$

- **除以 $\sqrt{128}$。** 若乘积各项近似独立且方差为 1，128 项之和的标准差约为 $\sqrt{128}$。缩放可避免分数仅因维度增加就变得过大，使 softmax 过早饱和。这是近似直觉。
- **加掩码。** 无填充时，$s\le t$ 的 $M_{ts}=0$，未来位置为 $-\infty$。对每一行沿键的位置轴做 softmax。被遮住的位置权重为零。
- **手算一行。** 假设“北”对“我、在、北”的缩放后分数为 $(0,\ln2,\ln3)$。指数比例为 $1:2:3$，输出就是 $V_{\text{我}}/6+V_{\text{在}}/3+V_{\text{北}}/2$。后面的“京、。”不参与。这里的数是教学示例。
- **合头与相加。** 将 16 份 128 维的结果拼成 $C_{\mathrm{cat}}$，经 $W_O$ 混合各头信息，得到 $R=X+C_{\mathrm{cat}}W_O^\top$。拼接保留各头特征，加法把分支结果写回原表示，两者不可混用。


## 4　激活函数｜为什么源码里同时有 SiLU、SwiGLU 和 Softmax

### 4.1　常见激活函数放在一起看

| 名称与名字来源 | 数学形式 | 要记住的区别 | Qwen3-1.7B 的用法 |
|---|---|---|---|
| Sigmoid，S 形逻辑函数 | $\sigma(x)=1/(1+e^{-x})$ | 每个数单独得到 0 到 1 之间的系数，多项不保证相加为 1 | SiLU 内部使用 |
| ReLU，Rectified Linear Unit，修正线性单元 | $\max(0,x)$ | 负半轴输出和导数均为零 | 仅供比较 |
| GELU，Gaussian Error Linear Unit，高斯误差线性单元 | $x\Phi(x)$，$\Phi$ 是标准正态分布函数 | 用高斯累计概率平滑地调节输入 | 仅供比较 |
| SiLU，Sigmoid Linear Unit | $x\sigma(x)$ | 平滑、允许负输出，局部导数可为负 | 每个块的门分支 |
| Softmax，归一化指数函数 | $p_i=e^{z_i}/\sum_j e^{z_j}$ | 多个分数相互竞争，同一行加起来为 1 | 注意力权重和词表分布。训练交叉熵可以直接接受 logits |

**SiLU 这名字怎么来的？** [Elfwing 等人的论文](https://arxiv.org/abs/1702.03118)使用了 Sigmoid-weighted Linear Unit 这一名称。[Swish](https://arxiv.org/abs/1710.05941) 通常写成 $x\sigma(\beta x)$，固定 $\beta=1$ 时正好就是 SiLU。把这种函数放进 [GLU 门控结构](https://arxiv.org/abs/1612.08083)的一条分支，就得到 [Shazeer 论文中的 SwiGLU](https://arxiv.org/pdf/2002.05202#page=2)。

### 4.2　每层为什么有 gate、up、down 三个矩阵

将第一次残差结果归一化，记为 $B_2=\mathrm{RMSNorm}_{2,\ell}(R)$。下列操作在每个位置独立执行。

$$
G=B_2W_g^\top,\quad U=B_2W_u^\top,\quad
H=\mathrm{SiLU}(G)\odot U,\quad
X^{(\ell+1)}=R+HW_d^\top.
$$

| 操作 | 名称的含义 | 工程中做了什么 |
|---|---|---|
| `gate_proj` | gate 是调节通道的门 | 把 2,048 个输入特征投影到 6,144 个门分数 |
| `up_proj` | up 是升维 | 从同一输入并行产生 6,144 个内容特征 |
| `SiLU(gate) * up` | 门控乘法 | 一对一相乘，仍是 6,144 维。门系数可以变号、缩小或放大内容 |
| `down_proj` | down 是降维 | 混合门控后的特征，映回 2,048 维，使其能与 $R$ 相加 |

**工程对照。** Transformers 将两条投影写开。所查 [vLLM 的 Qwen3 实现](https://github.com/vllm-project/vllm/blob/main/vllm/model_executor/models/qwen3.py)可把 Q、K、V 投影合并为 `qkv_proj`，把 gate、up 合并为 `gate_up_proj`。忽略张量并行分片时，后者逻辑输出是 12,288 维。[`SiluAndMul`](https://docs.vllm.ai/en/latest/api/vllm/model_executor/layers/activation/) 取前半做 SiLU，再和后半相乘。算子名和执行方式变了，目标公式相同。

### 4.3　手算一次门控反传

只取一个通道，设 $m=u\,g\sigma(g)$，$s=\sigma(g)$。由 $\sigma'(g)=s(1-s)$ 和乘积法则，

$$
\mathrm{SiLU}'(g)=s+gs(1-s).
$$

如果损失对 $m$ 的上游梯度为 $\delta=\partial L/\partial m$，那么

$$
\frac{\partial L}{\partial g}=\delta\,u\,[s+gs(1-s)],\qquad
\frac{\partial L}{\partial u}=\delta\,g s.
$$

下面设 $u=3,\delta=1$。数值来自双精度小算例，第 7 节可复算中间一行。

| 门输入 $g$ | SiLU 输出 | 门控结果 $m$ | 门梯度 $\partial L/\partial g$ | 内容梯度 $\partial L/\partial u$ |
|---:|---:|---:|---:|---:|
| −2 | −0.2384 | −0.7152 | −0.2724 | −0.2384 |
| −1 | −0.2689 | −0.8068 | 0.2170 | −0.2689 |
| 0 | 0 | 0 | 1.5000 | 0 |
| 1 | 0.7311 | 2.1932 | 2.7830 | 0.7311 |
| 2 | 1.7616 | 5.2848 | 3.2724 | 1.7616 |

**最值得记的是中间一行。** 门输入等于 0 时，改变内容 $u$ 不会改变当前输出，内容梯度为 0。但稍微改变门 $g$ 就能让内容通过，所以门梯度为 $3\times0.5=1.5$。看到一批激活为零时，应分别检查两条分支的梯度。这个结论针对单个通道和位置，参数梯度还要汇总其他位置。

## 5　输出与损失｜模型如何知道“京”的分数不够高

28 块结束后，最终归一化得到 $Y=\mathrm{RMSNorm}_f(X^{(28)})$。输出头共用输入词嵌入矩阵 $E$。

$$
Z=YE^\top,\qquad p_{t,j}=\frac{e^{Z_{t,j}}}{\sum_k e^{Z_{t,k}}}.
$$

$Z_{t,j}$ 是位置 $t$ 对第 $j$ 个候选的原始分数。每个候选的输出权重和它在输入端的向量是同一行。输出宽度 151,936 表示配置中矩阵行数，不等于中文汉字数，也不保证每一行都对应常用文本。

| 从 0 开始的位置 | 0 | 1 | 2 | 3 | 4 |
|---|---|---|---|---|---|
| 示例输入 | 我 | 在 | 北 | 京 | 。 |
| 完整语言建模的下一个目标 | 在 | 北 | 京 | 。 | 忽略 |
| 只监督一次时传给模型的 `labels` | −100 | −100 | −100 | 京的 ID | −100 |
| 模型内部错位后参与损失的目标 | 忽略 | 忽略 | 京的 ID | 忽略 | 忽略 |

**位置 2 的输出预测位置 3 的 token。** Transformers 的标准因果语言模型损失会在内部错位。使用 `model(input_ids=ids, labels=labels)` 时按原位置传标签。自己实现交叉熵时才手动配对 `logits[:, :-1]` 和 `labels[:, 1:]`。做两次错位就变成预测下下个 token。`-100` 控制是否计入损失，因果掩码控制能看见谁，两者作用不同。

对 $N$ 个参与监督的位置取平均，记每个输出位置配对的下一项为 $y_t$。

$$
L=-\frac1N\sum_{t\in\mathcal I}\log p_{t,y_t},\qquad
\frac{\partial L}{\partial Z_{t,j}}=\frac{p_{t,j}-\mathbf 1[j=y_t]}{N}.
$$

未计入损失的行，其直接 logit 梯度为零。若有效目标为零，应检查数据，不要继续对空集合求均值。实现上通常用稳定的交叉熵直接处理 logits。

**手算例子。** 假设词表里仅有“京、方、风”，预测概率为 $(0.2,0.5,0.3)$，正确目标是“京”。单项损失 $-\ln 0.2\approx1.609$，三个分数的梯度为 $(-0.8,0.5,0.3)$。若直接沿负梯度调整这三个分数，“京”的分数会升高。真实训练更新的是共享参数，多条样本的贡献会相加。

**和热词加分有什么关系？** 若解码器只给“京”的 logit 加 $\ln 2$，在温度为 1 且未截断候选时，它相对其他候选的概率比会翻倍。新概率是 $0.4/(0.4+0.5+0.3)=1/3$。这次加分只影响解码时的分布，模型权重保持不变。若改成训练，则要从交叉熵开始把梯度送回网络。


## 6　反向传播｜从词表逆向走完一个解码块

记 $dA=\partial L/\partial A$，代表损失对 $A$ 的梯度。反传在计算“输入改一点，最终损失会怎样变”，并不尝试从输出还原原句。读这一节时，可以把两个残差加法和每个分叉点标出来。

### 6.1　先掌握三个规则

| 前向计算 | 反向计算 | 直觉 |
|---|---|---|
| $Y=XW^\top$ | $dX=dY\,W$，$dW=dY^\top X$ | 对输入求导要用权重，对权重求导要用此前输入。求权重梯度时将批和位置展平成样本行 |
| $Y=A+B$ | $dA=dY,\ dB=dY$ | 两个加数都以系数 1 影响输出 |
| $Y=A\odot B$ | $dA=dY\odot B,\ dB=dY\odot A$ | 对一边求导时，另一边就是乘数 |

同一个量被多条路径使用时，所有路径的梯度要相加。这个规则会在残差、GQA、门控两路和共享词表四个地方出现。

### 6.2　从输出头回到第 28 块

由 $Z=YE^\top$ 得到 $dY=dZ\,E$ 和 $dE_{\mathrm{out}}=dZ^\top Y$。先保留输出端对词表的贡献。再经过最终 RMSNorm 的反传，得到第 28 块输出的梯度。

**反传中的“上游”怎么理解？** 对任一中间结果 $y=f(x)$，上游梯度 $dy$ 由更靠近损失的运算传来。当前层把它乘上自己的局部导数，再送给前一层。下式把这个过程用于归一化。

**RMSNorm 的通用反传。** 回忆 $r=\sqrt{\mathrm{mean}(x^2)+\epsilon}$、$\hat x=x/r$ 和 $y=\gamma\odot\hat x$。令 $v=dy\odot\gamma$，则

$$
dx=\frac{v-\hat x\,\mathrm{mean}(v\odot\hat x)}{r},
\qquad d\gamma=\sum_{\text{共享位置}}dy\odot\hat x.
$$

第一项来自分子，第二项是分母随输入变化产生的修正。`mean` 沿被归一化的特征维度计算。$d\gamma$ 沿使用同一参数的批次、位置以及适用的头维汇总。把这套公式用于最后一层、块内两处归一化和 QK-Norm，只需变更宽度与汇总轴。

### 6.3　先过第二条残差和 SwiGLU

令 $D_o=dX^{(\ell+1)}$。回顾 $X^{(\ell+1)}=R+HW_d^\top$，其中 $H=\mathrm{SiLU}(G)\odot U$。

$$
\begin{aligned}
dH&=D_oW_d,& dW_d&=D_o^\top H,\\
dG&=dH\odot U\odot\mathrm{SiLU}'(G),&
dU&=dH\odot\mathrm{SiLU}(G),\\
dW_g&=dG^\top B_2,&dW_u&=dU^\top B_2,\\
dB_2&=dG W_g+dU W_u.
\end{aligned}
$$

把 $dB_2$ 通过第二次块内归一化的反传，并加回直通梯度。

$$
dR=D_o+\mathrm{RMSNormBack}_2(dB_2).
$$

若漏了 $D_o$，程序仍可能正常运行，梯度却已改变。这也是为什么只检查前向输出还不够。

### 6.4　再过输出投影、注意力和 GQA

由 $R=X+C_{\mathrm{cat}}W_O^\top$，得到 $dW_O=dR^\top C_{\mathrm{cat}}$、$dC_{\mathrm{cat}}=dR W_O$。按前向拼接的相反顺序拆回 16 个头。对于每个头，

$$
\begin{aligned}
C&=PV,&dV&=P^\top dC,&dP&=dC V^\top,\\
P&=\mathrm{softmax}(S),&
dS&=P\odot\left(dP-\mathrm{rowsum}(dP\odot P)\right).
\end{aligned}
$$

这里 `rowsum` 对每一行求和后保留一个长度为 1 的轴，广播回原行。它说明注意力概率彼此影响。被因果掩码屏蔽的位置，$dS$ 也为零。

$$
dQ=\frac{dS\,K}{\sqrt{128}},\qquad dK=\frac{dS^\top Q}{\sqrt{128}}.
$$

1. **合并 KV。** 例如 Q0 和 Q1 对同一个 K0 的梯度相加，V0 同理。直接求平均会少一半。
2. **反向旋转。** 若 $q'=R_tq$，则 $dq=R_t^\top dq'=R_{-t}dq'$。对 K 做相同操作，V 没有这一步。
3. **反向归一化。** 将 Q、K 的梯度各自送回 128 维 RMSNorm，再拼回投影前的头排列。记投影输出梯度为 $dQ_0,dK_0,dV_0$。此处 $V_0$ 表示拆头之前的 V 投影。
4. **三路求和。** $dA=dQ_0W_Q+dK_0W_K+dV_0W_V$。每个矩阵用 $dW_Q=dQ_0^\top A$ 这条规则求梯度，K、V 同理。
5. **回到块入口。** $dX=dR+\mathrm{RMSNormBack}_1(dA)$。第一项来自第一次残差的直接路径。将 $dX$ 送给前一块。

从 `layers.27` 到 `layers.0` 反复执行这些步骤。反传次序与前向相反，不能把层号当作 token 的时间顺序。

**跟着第 12 章复算注意力。** 只看一个头的一个分量，值是 $(6,3,10)$，分配比例为 $(1/6,2/6,3/6)$，加权和 $c=7$。假设上游梯度是 1，值的梯度就是这三个比例。缩放后每个分数的梯度为 $p_i(v_i-c)$，结果是 $(-1/6,-4/3,3/2)$。第二项读作“负三分之四”。这三个数相加是零，符合 softmax 对整体平移不敏感的性质。门控算例中也有一个 1.5，两个结果来自不同的导数。

### 6.5　词表为什么收两份梯度

设输入端匹配到同一个 ID $j$ 的位置集合是 $\{t:i_t=j\}$。共享权重的总梯度为

$$
dE[j,:]=dE_{\mathrm{out}}[j,:]+\sum_{t:i_t=j}dX^{(0)}[t,:].
$$

只监督“北”预测“京”时，输入里的未来位置“京”不会影响这次预测，所以该位置输入向量的梯度是零。但正确候选“京”在输出端参与了打分，词表对应行仍会收到梯度。检查问题时要区分 `embedding 输出.grad` 与 `embedding.weight.grad`。

### 6.6　什么时候真正更新权重

`loss.backward()` 沿计算图反传，把参数梯度累加到 `.grad`。普通随机梯度下降（Stochastic Gradient Descent，SGD）的更新为 $\theta\leftarrow\theta-\eta\,d\theta$。Adam 根据梯度的一阶与二阶矩估计调节步长，AdamW 将权重衰减从自适应梯度更新里分离。这里用 SGD 演示更新，未推断 Qwen3 的完整训练配方。

```python
optimizer.zero_grad(set_to_none=True)       # 开始一次独立更新
loss = model(input_ids=ids, labels=labels, use_cache=False).loss
loss.backward()                            # 计算并累加梯度
optimizer.step()                           # 修改可训练参数
```

`model.eval()` 切换模块的训练与评估行为，仍可求导。`torch.no_grad()` 关闭相应范围内的反向计算图记录。做梯度累积时通常在多个微批次反传完后才更新参数，同时处理好损失的缩放。


## 7　最小经验集｜做完这六个检查

### 边听边算的最小实验

用 Python 3 即可运行。前两个差分实验每次只动一个输入，分别检查注意力分数和门输入。最后一行打印交叉熵与单次加分后的概率，便于对比训练和推理。

```python
from math import exp, log, isclose

def softmax(z):
    terms = [exp(x - max(z)) for x in z]
    return [x / sum(terms) for x in terms]

def attention(scores):
    return sum(p*v for p, v in zip(softmax(scores), [6, 3, 10]))

scores = [0, log(2), log(3)]
result = attention(scores)
weights = softmax(scores)
grad = [p*(v-result) for p, v in zip(weights, [6, 3, 10])]
assert isclose(result, 7)
for i, g in enumerate(grad):
    h = 1e-5
    lo, hi = scores[:], scores[:]
    lo[i] -= h
    hi[i] += h
    assert abs((attention(hi) - attention(lo))/(2*h) - g) < 1e-8
print(round(result, 4), [round(x, 4) for x in grad])

def gate(g, u):
    return g / (1 + exp(-g)) * u

print(gate(0, 3), round((gate(h, 3)-gate(-h, 3))/(2*h), 6))
print(round(-log(0.2), 6), round(softmax([log(0.2)+log(2), log(0.5), log(0.3)])[0], 6))
```

本次运行输出为

```text
7.0 [-0.1667, -1.3333, 1.5]
0.0 1.5
1.609438 0.333333
```

### 从一个标量到 28 个解码块

以下六组记录来自配套实验。原尺寸检查在 `meta` 设备上只构建结构。所有数值实验使用 CPU 和随机缩小版，保留 28 块、16 个 Q 头、8 个 KV 头，隐藏宽度 128、每头 8 维、前馈宽度 384、词表 128 行。没有加载 1.7B 预训练权重。以下是本次执行结果，不是模型效果基准。

| 练习 | 自己做的动作 | 这次观察到什么 | 失败时第一步查什么 |
|---|---|---|---|
| ① 核对模型规模 | 打印第一块各矩阵形状，检查输入输出权重是否为同一对象 | 原尺寸去重参数 1,720,574,976 | 词表是否重复算，KV 头是否误用 16，QK-Norm 是否按头数重复算 |
| ② 验证一个导数 | 对 SiLU 门输入加减 $10^{-5}$，用中心差分估计斜率 | 双精度差分与自动求导最大绝对差约 $2.47\times10^{-11}$ | 是否漏掉乘积法则的一项，内容分支是否漏乘 |
| ③ 找到一次损失影响的位置 | 只让位置 2 预测位置 3。查看每个输入位置的梯度，再修改未来输入 | 位置 3、4 的输入梯度为 0，前 3 个位置的分数不变，目标词表行梯度范数约 11.20 | 标签是否移了两次，是否误把损失忽略当作因果屏蔽 |
| ④ 验证完整反传 | 对照手写的矩阵公式和 Transformers 自动求导 | 28 块的中间值和梯度均通过断言。310 个独立参数张量的梯度最大绝对差约 $1.19\times10^{-6}$ | 按层定位，先查两条残差、KV 求和、归一化轴和共享词表 |
| ⑤ 验证 KV 缓存 | 缓存“我、在”，只送“北”，与一次性处理“我、在、北”的同一位置比较 | 小模型 logits 最大绝对差约 $4.47\times10^{-7}$ | 位置偏移、缓存是否重复追加、掩码是否覆盖了正确的键 |
| ⑥ 分开反传和更新 | 分别在 `backward` 和 `step` 后比较权重 | 仅反传时最大变化 0。一次 SGD 更新后最大变化约 $3.41\times10^{-4}$，该样本损失从 4.626548 降至 4.471920 | 梯度是否被清空，参数是否冻结，优化器是否包含目标参数 |

**怎样把练习变成经验？** 每次先预测结果，再动手改一处。试着把 KV 梯度的求和换成平均，或者漏掉一条残差反传。验证前向是否仍然正确、梯度检查是否失败。最后修回并复跑。单次损失下降只说明这个训练样本的变化，判断泛化要另用独立数据。

### 两笔可以自己算的工程账

**参数量。** 每个解码块有 7 个线性矩阵和 4 条归一化缩放向量。下表按原模型尺寸计算。

| 组成 | 计算 | 参数量 |
|---|---|---:|
| Q、K、V、O | $2(2048^2)+2(2048\times1024)$ | 12,582,912 |
| gate、up、down | $3(2048\times6144)$ | 37,748,736 |
| 块内四个 RMSNorm | $2\times2048+2\times128$ | 4,352 |
| 单块小计 | 三行相加 | 50,336,000 |
| 28 块 | $28\times50,336,000$ | 1,409,408,000 |
| 输入和输出共用词表 | $151936\times2048$ | 311,164,928 |
| 最终 RMSNorm | $2048$ | 2,048 |
| 全模型去重总数 | 28 块、共享词表和最终归一化 | **1,720,574,976** |

这三个 MLP 矩阵约占单块参数的 75%。这个比例不能直接当作推理时间占比。推理耗时还取决于序列长度、批大小、数据精度和算子效率。

**KV 缓存。** 每个位置在每一层都需保存 K 和 V 各一份。按 BF16 每元素 2 字节估算，

$$
2\ (K,V)\times28\ (\text{层})\times8\ (\text{KV 头})\times128\ (\text{头宽})\times2\ (\text{字节})
=114688\ \text{字节}=112\ \text{KiB/token}.
$$

单序列 8,192 个 token 约占 896 MiB。这个数只算逻辑 KV 内容，不含权重、算子临时空间、缓存块对齐、碎片或并行部署的复制开销。注意力里临时把 K、V 展开给 16 个查询头，不表示缓存就要保存 16 份。训练时为了求导保留的中间激活，与推理时为了复用历史保存的 KV 用途也不同。

### 回到语音工程，先判断改在哪一层

| 需求 | 改动位置 | 是否需要反向传播 | 先看什么 |
|---|---|---|---|
| 让某个专名在候选中更容易被选中 | 在支持的解码流程里调整对应 token 序列的分数 | 直接做解码偏置不需要 | 热词召回、非热词误插入、整体字错误率 |
| 复用完全相同的前缀，减少重复计算 | 匹配前缀并复用各层历史 KV | 纯推理复用不需要 | 命中率、首 token 延迟、相同位置 logits、显存 |
| 希望模型从标注样本中学到新的上下文规律 | 对选定的可训练参数做监督微调 | 需要 | 未见说话人或未见文本上的结果、原能力回退 |

这里借用语音工程中的问题说明决策。具体 ASR 模型若含声学编码器或额外投影层，应以它自己的配置与实现重新核对，不能直接套用本页的头数和缓存尺寸。

### 工程名字怎么念

- `q_proj`、`k_proj`、`v_proj` 和 `o_proj`。分别读字母再接 projection。Q、K、V 分别代表 Query、Key、Value，O 代表 Output。前面三路负责提问、匹配和取值，最后一路负责混合多个头。
- `gate_proj`、`up_proj`、`down_proj`。Gate 是门，up 是升高，down 是降低。Gate projection 计算门输入，up projection 产生内容，down projection 将乘积映射回原宽度。
- `SiluAndMul` 是 vLLM 中一个算子名。And 表示“和”，Mul 是 multiply 的缩写，意为乘。对应先对一半通道取 SiLU，再与另一半通道逐项相乘。
- `loss.backward()` 里的 loss 是损失，backward 是向后。`optimizer.step()` 里的 step 是走一步。训练日志里说一次 step，通常是做完一次优化器更新，要留意有没有把多个微批次合在一次更新里。
- SGD 读 S、G、D，Stochastic 是随机，Gradient 是梯度，Descent 是下降。口播的手算假设总梯度为 $-2.4$，学习率为 $0.01$，所以 $2-0.01\times(-2.4)=2.024$。

## 8　读原始资料时先看哪里

1. **模型规格。** [官方模型卡](https://huggingface.co/Qwen/Qwen3-1.7B) 查型号与注意力头。[config.json](https://huggingface.co/Qwen/Qwen3-1.7B/blob/main/config.json) 查实际维度、`hidden_act`、`tie_word_embeddings` 和 `rope_theta`。[Qwen3 Technical Report 第 2 节与表 1](https://arxiv.org/pdf/2505.09388#page=3) 查结构选择。
2. **教材。** Jurafsky 与 Martin 的《Speech and Language Processing》[第 6 章](https://web.stanford.edu/~jurafsky/slp3/6.pdf)讲激活和计算图，[第 7 章](https://web.stanford.edu/~jurafsky/slp3/7.pdf)讲残差流、注意力和语言建模。《动手学深度学习》可只读[反向传播](https://zh.d2l.ai/chapter_multilayer-perceptrons/backprop.html)、[多头注意力](https://zh.d2l.ai/chapter_attention/multihead-attention.html)和 [Transformer 块](https://zh.d2l.ai/chapter_transformers/transformer-block.html)。
3. **对着代码读。** 在 [Transformers 4.51.3 的 Qwen3 实现](https://github.com/huggingface/transformers/blob/v4.51.3/src/transformers/models/qwen3/modeling_qwen3.py) 依次搜 `Qwen3DecoderLayer`、`Qwen3MLP`、`Qwen3Attention`、`eager_attention_forward`、`Qwen3RMSNorm`、`Qwen3ForCausalLM`。损失错位另见 [ForCausalLMLoss](https://github.com/huggingface/transformers/blob/main/src/transformers/loss/loss_utils.py)。后者及 vLLM 的 main 分支会更新，配套实验固定使用 Transformers 4.51.3。
4. **模块来源。** [Transformer](https://arxiv.org/abs/1706.03762)、[残差连接的代表工作](https://arxiv.org/abs/1512.03385)、[RMSNorm](https://arxiv.org/abs/1910.07467)、[RoPE](https://arxiv.org/abs/2104.09864)、[GQA](https://arxiv.org/abs/2305.13245)、[权重共享](https://arxiv.org/abs/1608.05859)。激活函数的直接论文链接见第 4 节，另可对照 [GELU](https://arxiv.org/abs/1606.08415)。
5. **工程验证。** [PyTorch 自动微分](https://docs.pytorch.org/tutorials/beginner/basics/autogradqs_tutorial.html)、[Adam](https://arxiv.org/abs/1412.6980)、[AdamW](https://arxiv.org/abs/1711.05101)、[Transformers 缓存说明](https://huggingface.co/docs/transformers/en/cache_explanation)。实验先按第 7 节的六个问题验证，再看性能优化。

**合上文档后的验收题**　拿一张纸，画出一个完整的解码块，在两次残差、三路 QKV、两路门控和共享词表处标出梯度如何分流与相加。最后说明为什么修改热词分数不需要反传，而让参数从新样本中学习需要反传。
