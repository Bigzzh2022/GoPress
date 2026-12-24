---
title: 欢迎使用 Firefly
published: 2025-01-15T00:00:00Z
updated: 2025-01-15T00:00:00Z
description: 这是一篇示例文章，演示 frontmatter、代码高亮与目录结构。
image: ""
category: 公告
tags:
  - Firefly
  - 入门
pinned: true
draft: false
lang: zh-CN
---

## 开始写作

把 Markdown 文件放进 `content/posts/`，文件名就是文章的 slug。frontmatter 负责标题、发布时间、分类、标签与封面等元数据，正文使用标准 Markdown。

```go
package main

import "fmt"

func main() {
	fmt.Println("Hello, Firefly")
}
```

> 代码块由 Chroma 高亮，样式类与 Firefly 的代码块保持一致。
