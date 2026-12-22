from html.parser import HTMLParser
from pathlib import Path
import re
import sys
from pglast import parse_sql

ROOT = Path(__file__).resolve().parents[2]

class AuditParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.forms_open = 0
        self.forms_close = 0
        self.resources = []
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if "id" in attrs:
            self.ids.append(attrs["id"])
        if tag == "form":
            self.forms_open += 1
        if tag in ("script", "link"):
            key = "src" if tag == "script" else "href"
            value = attrs.get(key, "")
            if value and not value.startswith(("http://", "https://", "data:")):
                self.resources.append(value)
    def handle_endtag(self, tag):
        if tag == "form":
            self.forms_close += 1

pairs = [
    ("v4/index.html", "v4/assets/js/app.js"),
    ("v4/sample-workspace.html", "v4/assets/js/sample-workspace-ui.js"),
    ("v4/online-admin/index.html", "v4/online-admin/admin.js"),
    ("v4/online-admin/staff.html", "v4/online-admin/staff.js"),
]
failed = []
for html_path, js_path in pairs:
    parser = AuditParser()
    parser.feed((ROOT / html_path).read_text(encoding="utf-8"))
    duplicates = sorted({item for item in parser.ids if parser.ids.count(item) > 1})
    if duplicates:
        failed.append(f"{html_path}: duplicate IDs {duplicates}")
    if parser.forms_open != parser.forms_close:
        failed.append(f"{html_path}: unbalanced forms {parser.forms_open}/{parser.forms_close}")
    js = (ROOT / js_path).read_text(encoding="utf-8")
    refs = set(re.findall(r'(?:\$|setText|show|set)\(["\']([^"\']+)["\']', js))
    missing = sorted(refs - set(parser.ids) - {"publicStatus"})
    if missing:
        failed.append(f"{js_path}: missing HTML IDs {missing}")
    for resource in parser.resources:
        resolved = (ROOT / html_path).parent / resource
        if not resolved.exists():
            failed.append(f"{html_path}: missing local asset {resource}")

for sql_path in [
    ROOT / "v4/database/009-live-applications-and-staff.sql",
    ROOT / "v4/database/010-verify-live-applications.sql",
]:
    try:
        parse_sql(sql_path.read_text(encoding="utf-8"))
    except Exception as exc:
        failed.append(f"{sql_path.name}: SQL parse error: {exc}")

config = (ROOT / "v4/online-admin/config.js").read_text(encoding="utf-8")
if not re.search(r'url:\s*""\s*,\s*publishableKey:\s*""', config):
    failed.append("Development browser config must stay disconnected")
if "SUPABASE_SERVICE_ROLE_KEY" in config or "sb_secret_" in config.lower() or re.search(r"service_role\s*[:=]", config, re.I):
    failed.append("Browser config must never contain a service-role credential")

for path in [
    ROOT / "v4/assets/js/app.js",
    ROOT / "v4/online-admin/admin.js",
    ROOT / "v4/online-admin/staff.js",
]:
    if "demo123" in path.read_text(encoding="utf-8"):
        failed.append(f"{path.name}: legacy demo password remains")

if failed:
    print("\n".join(failed))
    sys.exit(1)
print("PASS: HTML IDs/forms/assets, browser config, legacy demo-password scan, SQL parse")
