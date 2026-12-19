"""Controles locais de higiene, sem executar arquivos do projeto ou exibir valores."""
import json
import sys
from pathlib import Path

def run(root):
    found, checks = [], []
    def check(name, passed, path, level, category):
        checks.append({"name":name,"passed":passed})
        if not passed:
            found.append(dict(ruleId=name,file=path,severity=level,category=category))
    def regular(name):
        p=root/name
        return not p.is_symlink() and p.is_file()
    def text(name):
        if (root/name).stat().st_size>1048576:
            raise ValueError("FILE_TOO_LARGE")
        return (root/name).read_text(encoding="utf-8")
    if regular("package.json"):
        package=json.loads(text("package.json"))
        if package.get("dependencies") or package.get("devDependencies"):
            check("node-lock",any(regular(f) for f in ("package-lock.json","yarn.lock","pnpm-lock.yaml","bun.lock","bun.lockb","npm-shrinkwrap.json")),"package.json","medium","dependencies")
    if regular("requirements.txt"):
        lines=[x.strip() for x in text("requirements.txt").splitlines() if x.strip() and not x.strip().startswith("#")]
        if lines:
            check("python-pins",all("==" in s and "*" not in s for s in lines),"requirements.txt","medium","dependencies")
    if regular("Dockerfile"):
        users=[line.split()[1] for line in text("Dockerfile").splitlines() if line.strip().lower().startswith("user ") and len(line.split())>1]
        check("explicit-nonroot",bool(users) and users[-1].split(":")[0] not in ("0","root"),"Dockerfile","medium","configuration")
    for name in [".env.example",".env.sample",".env"]:
        if regular(name):
            ignore=text(".gitignore").splitlines() if regular(".gitignore") else []
            check("env-ignore",any(v.strip() in (".env","/.env",".env*","**/.env") for v in ignore),".gitignore","high","secrets")
            break
    if not checks:
        raise ValueError("NO_APPLICABLE_CHECKS")
    return {"findings":found,"checks":checks}

if __name__=="__main__":
    try:
        report=run(Path.cwd())
    except (ValueError,OSError,AttributeError):
        sys.exit("BASELINE_UNAVAILABLE")
    print(json.dumps(report))
    if "--gate" in sys.argv and report["findings"]:
        sys.exit(1)
