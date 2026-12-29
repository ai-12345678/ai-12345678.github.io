#!/usr/bin/env python3
"""Build the GitHub Pages site from the repository root.

Rules:
- Copy the hand-written home page and publishable content directories to _site/.
- Copy the Sandbox download app and audio player without article export controls.
- Generate a sibling HTML page for every Markdown file under linux/, agents/, lang/, golang/, models/, network/, asm/, speech/, webrtc/, cpp/, and tcp/.
- Keep the original Markdown files available for download.
- Export each document as its own EPUB, and list the articles in opds.xml.
"""

from __future__ import annotations

import html
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote

import markdown

from epub_export import article_epub_path, build_article_epubs

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "_site"
# The audio player and download app are prebuilt. Their pages need no PDF or EPUB controls.
STATIC_APPS = ("sandbox", "audio")
CONTENT_DIRS = tuple(ROOT / name for name in (
    "linux", "agents", "lang", "golang", "models", "network", "asm", "speech", "webrtc", "cpp", "tcp",
))
PUBLISH_ENTRIES = (
    "index.html", "download", "assets", "kubernetes", *(path.name for path in CONTENT_DIRS), *STATIC_APPS,
)
PDF_ASSET = Path("assets", "pdf-export.js")
EPUB_STYLE = Path("assets", "epub-export.css")


def extract_title(source: str, fallback: str) -> str:
    for line in source.splitlines():
        if line.startswith("# "):
            return line[2:].strip()
    return fallback


def asset_href(page: Path, target: Path) -> str:
    relative = Path(os.path.relpath(SITE / target, page.parent)).as_posix()
    return html.escape(quote(relative), quote=True)


def epub_button(page: Path) -> str:
    path = page.relative_to(SITE)
    href = asset_href(page, article_epub_path(path))
    filename = html.escape("-".join(path.with_suffix("").parts) + ".epub", quote=True)
    return f'<a class="epub-export-button" href="{href}" download="{filename}">导出 EPUB</a>'


def epub_style(page: Path) -> str:
    return f'<link rel="stylesheet" href="{asset_href(page, EPUB_STYLE)}">'


def render_page(title: str, body: str, md_href: str, page: Path) -> str:
    safe_title = html.escape(title)
    # Keep the full bilingual index readable on small screens and in print.
    if page.name in {"esp32-s3-hardware.html", "esp32-signals.html", "esp32-audio-playback.html", "ai-learning-coach.html", "qwen3-math.html"}:
        body = body.replace("<table>", '<div class="study-table" tabindex="0"><table>').replace("</table>", "</table></div>")
    safe_md_href = html.escape(md_href, quote=True)
    math_script = ""
    if 'class="arithmatex"' in body:
        math_script = r"""<script>
window.MathJax = {
  tex: {
    inlineMath: [['\\(', '\\)']],
    displayMath: [['\\[', '\\]']],
    processEscapes: true,
    processEnvironments: true
  },
  options: { ignoreHtmlClass: '.*', processHtmlClass: 'arithmatex' },
  svg: { fontCache: 'global' }
};
</script>
<script defer src="https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js"
  onerror="this.onerror=null;this.src='https://cdnjs.cloudflare.com/ajax/libs/mathjax/3.2.2/es5/tex-svg.js'"></script>"""
    mermaid_script = ""
    if 'class="language-mermaid"' in body:
        mermaid_script = """<script type="module">
import mermaid from 'https://esm.sh/mermaid@11/dist/mermaid.esm.min.mjs';
mermaid.initialize({ startOnLoad: false, securityLevel: 'strict' });
for (const [index, code] of Array.from(document.querySelectorAll('pre > code.language-mermaid')).entries()) {
  try {
    const { svg, bindFunctions } = await mermaid.render(`diagram-${index}`, code.textContent);
    const panel = document.createElement('div');
    panel.className = 'mermaid-diagram';
    panel.innerHTML = svg;
    code.parentElement.replaceWith(panel);
    bindFunctions?.(panel);
  } catch (error) {
    console.error('Unable to render Mermaid diagram', error);
  }
}
</script>"""
    return f"""<!DOCTYPE html>
<html lang=\"zh-CN\">
<head>
<meta charset=\"UTF-8\">
<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">
<title>{safe_title}</title>
<style>
  :root {{
    --bg: #f6f7f9;
    --panel: #ffffff;
    --text: #1f2328;
    --muted: #656d76;
    --border: #d8dee4;
    --blue: #0969da;
  }}
  * {{ box-sizing: border-box; }}
  body {{
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"PingFang SC\", \"Microsoft YaHei\", sans-serif;
    background: var(--bg);
    color: var(--text);
    font-size: 16px;
    line-height: 1.75;
  }}
  .page {{
    width: min(920px, calc(100% - 32px));
    margin: 0 auto;
    padding: 36px 0 64px;
  }}
  .toolbar {{
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 18px;
    font-size: 14px;
  }}
  .toolbar a {{ color: var(--blue); text-decoration: none; }}
  article {{
    padding: 34px 40px;
    border: 1px solid var(--border);
    border-radius: 16px;
    background: var(--panel);
  }}
  h1, h2, h3 {{ line-height: 1.3; }}
  h1 {{ margin-top: 0; font-size: 30px; }}
  h2 {{ font-size: 21px; margin-top: 32px; padding-bottom: 8px; border-bottom: 1px solid var(--border); }}
  h3 {{ font-size: 18px; }}
  code {{
    font-size: 14px;
    padding: .15em .35em;
    border-radius: 6px;
    background: #eff1f3;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }}
  pre {{
    overflow-x: auto;
    padding: 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: #f6f8fa;
  }}
  pre code {{ padding: 0; background: transparent; }}
  div.arithmatex {{ overflow-x: auto; margin: 24px 0; padding: 8px 0; }}
  .arithmatex mjx-container[display="true"] {{ margin: 0 !important; }}
  .mermaid-diagram {{ overflow-x: auto; margin: 24px 0; }}
  .mermaid-diagram svg {{ display: block; max-width: none !important; margin: 0 auto; }}
  img {{ display: block; max-width: 100%; height: auto; margin: 20px auto; }}
  table {{ width: 100%; border-collapse: collapse; }}
  .study-table {{ overflow-x: auto; }}
  .study-table td {{ overflow-wrap: anywhere; }}
  .study-table th {{ white-space: nowrap; }}
  @media screen and (max-width: 800px) {{ .study-table table {{ min-width: 660px; }} }}
  @media print {{ .study-table {{ overflow: visible; font-size: 10pt; }} }}
  article:has(.study-table) {{ overflow-wrap: anywhere; }}
  th, td {{ padding: 8px 10px; border: 1px solid var(--border); text-align: left; }}
  blockquote {{ margin-left: 0; padding-left: 16px; border-left: 4px solid var(--border); color: var(--muted); }}
  @media (max-width: 640px) {{ article {{ padding: 24px 20px; }} h1 {{ font-size: 26px; }} }}
</style>
{epub_style(page)}
{math_script}
</head>
<body>
<main class=\"page\">
  <nav class=\"toolbar\">
    <a href=\"/\">← 返回文档首页</a>
    <span class=\"export-actions\">
      <a href=\"{safe_md_href}\" download>下载 Markdown</a>
      {epub_button(page)}
    </span>
  </nav>
  <article>
{body}
  </article>
</main>
{mermaid_script}
</body>
</html>
"""


def publish_transcripts(source: Path, target: Path) -> None:
    """Only ship reading UI and text. Generate .txt links from the same paragraphs."""
    target.mkdir(parents=True, exist_ok=True)
    for name in ("index.html", "player.css", "player.js", "episodes.json"):
        shutil.copy2(source / name, target / name)
    seen: set[str] = set()
    links = []
    for ep in json.loads((target / "episodes.json").read_text(encoding="utf-8")):
        slug = ep["slug"]
        if not re.fullmatch("[a-z][a-z0-9]{0,23}", slug) or slug in seen:
            raise ValueError(f"Invalid or duplicate episode slug: {slug}")
        seen.add(slug)
        if practice := ep.get("practice"):
            if not re.fullmatch(r"[a-z][a-z0-9-]*-practice\.html", practice):
                raise ValueError(f"Invalid exercise page: {slug}")
            shutil.copy2(source / practice, target / practice)
        links.append(f'<p><a href="./{slug}.txt">{html.escape(ep["title"])}</a></p>')
        if not re.fullmatch(r"[a-z0-9_-]+/[a-z0-9-]+\.html", ep["note"]) or not (ROOT / Path(ep["note"]).with_suffix(".md")).is_file():
            raise ValueError(f"Missing episode notes: {slug}")
        if not 1 <= len(ep["chapters"]) <= 12:
            raise ValueError(f"Invalid chapter count: {slug}")
        text = [ep["title"], f'语音博客 · AI 工程早报  ·  第 {ep["number"]:02d} 期  ·  {ep["published"][:10]}']
        for chapter in ep["chapters"]:
            if not chapter["paras"] or not all(p.strip() and len(p) <= 360 and "\n" not in p for p in chapter["paras"]):
                raise ValueError(f"Invalid paragraph: {slug}")
            stamp = ""
            if "start" in chapter:
                minutes, seconds = divmod(round(chapter["start"]), 60)
                stamp = f"[{minutes:02d}:{seconds:02d}] "
            text.extend(["", stamp + chapter["title"], "", "\n\n".join(chapter["paras"])])
        (target / (slug + ".txt")).write_text("\n".join(text) + "\n", encoding="utf-8")
    index = target / "index.html"
    index.write_text(index.read_text(encoding="utf-8").replace("<!-- transcripts -->", "".join(links)), encoding="utf-8")


def copy_publish_entries() -> None:
    for entry_name in PUBLISH_ENTRIES:
        source = ROOT / entry_name
        target = SITE / entry_name
        if entry_name == "audio":
            publish_transcripts(source, target)
        elif entry_name in STATIC_APPS:
            shutil.copytree(source, target, ignore=shutil.ignore_patterns("src"))
        elif source.is_dir():
            shutil.copytree(source, target)
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, target)


def inject_export_controls(generated_pages: set[Path]) -> int:
    """Attach download controls to the hand-written pages and keep PDF exports available."""
    injected = 0
    for html_path in SITE.rglob("*.html"):
        if html_path.relative_to(SITE).parts[0] in STATIC_APPS:
            continue
        if html_path in (SITE / "index.html", SITE / "download" / "index.html"):
            continue
        page = html_path.read_text(encoding="utf-8")
        epub = SITE / article_epub_path(html_path.relative_to(SITE))
        if epub.is_file() and html_path not in generated_pages:
            controls = f'<div class="export-actions export-actions-static">{epub_button(html_path)}</div>'
            page = re.sub(r"</head\s*>", lambda match: epub_style(html_path) + "\n" + match[0],
                          page, count=1, flags=re.IGNORECASE)
            page = re.sub(r"<body\b[^>]*>", lambda match: match[0] + "\n" + controls + "\n",
                          page, count=1, flags=re.IGNORECASE)
        if 'pdf-export.js"></script>' in page:
            html_path.write_text(page, encoding="utf-8")
            continue

        # Relative URLs also work when the site is previewed under a subpath.
        tag = f'<script defer src="{asset_href(html_path, PDF_ASSET)}"></script>'
        closing_body = re.search(r"</body\s*>", page, flags=re.IGNORECASE)
        if closing_body:
            page = page[:closing_body.start()] + tag + "\n" + page[closing_body.start():]
        else:
            page += "\n" + tag + "\n"
        html_path.write_text(page, encoding="utf-8")
        injected += 1
    return injected


def main() -> None:
    if shutil.which("pandoc") is None:
        raise SystemExit("Pandoc is required to build the EPUB downloads.")
    if SITE.exists():
        shutil.rmtree(SITE)
    SITE.mkdir(parents=True)
    copy_publish_entries()

    # Keep each npm URL tied to its own checksums and launcher. No network access
    # or install scripts are needed to pack the already-published executables.
    downloads = SITE / "sandbox/downloads"
    for recipe in sorted((ROOT / "sandbox/src/npm").glob("*/pack.py")):
        subprocess.run([sys.executable, str(recipe)], check=True,
                       env={**os.environ, "SANDBOX_PAGES_DOWNLOADS": str(downloads)})

    generated_pages = {}
    for content_dir in CONTENT_DIRS:
        for md_path in content_dir.rglob("*.md"):
            rel = md_path.relative_to(ROOT)
            output_html = SITE / rel.with_suffix(".html")
            source = md_path.read_text(encoding="utf-8")
            title = extract_title(source, md_path.stem.replace("-", " ").title())
            body = markdown.markdown(
                source,
                extensions=["fenced_code", "tables", "sane_lists", "pymdownx.arithmatex"],
                extension_configs={"pymdownx.arithmatex": {"generic": True}},
                output_format="html5",
            )
            output_html.parent.mkdir(parents=True, exist_ok=True)
            output_html.write_text(
                render_page(title, body, md_path.name, output_html), encoding="utf-8"
            )
            generated_pages[output_html] = md_path

    document_sources = {
        page: generated_pages.get(page, ROOT / page.relative_to(SITE))
        for entry in PUBLISH_ENTRIES
        if entry not in ("assets", "download", *STATIC_APPS) and (SITE / entry).is_dir()
        for page in (SITE / entry).rglob("*.html")
    }
    article_count = build_article_epubs(SITE, document_sources, source_root=ROOT)
    injected = inject_export_controls(set(generated_pages))
    print(f"Pages build complete: generated={len(generated_pages)}, pdf_export={injected}, "
          f"article_epubs={article_count}, output={SITE}")


if __name__ == "__main__":
    main()
