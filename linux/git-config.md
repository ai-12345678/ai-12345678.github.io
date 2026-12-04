# Git 常用配置与文件变更查询

## 全局配置

适用于 macOS 和 Linux，执行一次后对当前用户的 Git 仓库生效。

```bash
git config --global alias.staged 'diff --cached --name-only'
git config --global alias.unstaged 'diff --name-only'
git config --global alias.untracked 'ls-files --others --exclude-standard'
git config --global alias.changed '!{ git diff HEAD --name-only; git ls-files --others --exclude-standard; } | sort -u'
git config --global core.quotePath false
```

## 使用方法

| 命令 | 作用 |
| --- | --- |
| `git staged` | 列出已暂存、尚未提交的文件（HEAD 与暂存区比较）。 |
| `git unstaged` | 列出已跟踪但尚未暂存的变更文件（暂存区与工作区比较）。 |
| `git untracked` | 列出未跟踪且未被标准忽略规则排除的文件。 |
| `git changed` | 列出工作区相对于 HEAD 的净变更及未跟踪文件，排序去重。 |
| `git status -sb` | 简洁显示分支及文件状态。 |

`git changed` 使用 shell 别名（`!`），要求仓库已有 HEAD 提交；暂存与未暂存的修改相互抵消时，可能不出现在净变更列表中。该别名从仓库根目录执行。

## 中文路径显示

默认情况下 Git 可能将中文路径显示为八进制转义，例如 `document/\\345...`。设置 `core.quotePath=false` 后，UTF-8 中文文件名可直接显示；制表符、换行等特殊字符仍可能被转义。

## 查看配置

```bash
git config --global --get-regexp '^alias\\.'
git config --global --get core.quotePath
```

参考：[Git config](https://git-scm.com/docs/git-config)、[Git diff](https://git-scm.com/docs/git-diff)、[Git ls-files](https://git-scm.com/docs/git-ls-files)。
