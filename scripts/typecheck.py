"""字級規範檢查：頁面、樣式、腳本不得寫死字級或字重，一律取用 type.css 的變數。圖內文字固定 14、字重 500 以下。"""
import glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = re.compile(r"font(?:-size|-weight)?\s*:\s*[^;}\"'`]*?(?<![\w-])(?:\d*\.?\d+(?:px|r?em|vw|%)|[1-9]00|bold(?:er)?)(?![\w-])[^;}\"'`]*")
CHART = re.compile(r"font-size=\"(?!14\")[^\"]*\"|font-weight=\"(?!400\"|500\")[^\"]*\"|fontSize:\s*(?!14\b)\S{1,4}")


def files():
    pats = ["*.html", "*.css", "*.js", "*/*.html", "*/*.js"]
    # Vue 版（app/）由 src/ 打包而成，查原始碼；打包出來的 app/app.* 不重查
    pats += ["src/**/*.vue", "src/**/*.css", "src/**/*.ts"]
    for pat in pats:
        for f in glob.glob(os.path.join(ROOT, pat), recursive=True):
            rel = os.path.relpath(f, ROOT).replace("\\", "/")
            if rel not in ("type.css", "src/styles/type.css", "app/app.js", "app/app.css") and not rel.startswith(("_", "vendor/", "data/", "assets/", "dist/")):
                yield rel, f


def main():
    bad, n = [], 0
    for rel, f in files():
        n += 1
        with open(f, encoding="utf-8") as h:
            txt = h.read()
        bad += [f"{rel}:{i}  {m.group(0)[:80]}" for i, line in enumerate(txt.splitlines(), 1) for r in (RAW, CHART) for m in r.finditer(line)]
        if rel.endswith(".html") and "<style>" in txt and "type.css" not in txt:
            bad.append(f"{rel}  沒有引用 type.css")
    print(f"檢查 {n} 個檔案，違規 {len(bad)} 處")
    print("\n".join(bad))
    sys.exit(bool(bad))


if __name__ == "__main__":
    main()
