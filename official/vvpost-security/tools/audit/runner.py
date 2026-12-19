"""Executa controles defensivos na cópia temporária. Somente metadados saem do contêiner."""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

VERSIONS = {"gitleaks":"8.30.1", "trivy":"0.77.0", "osv":"2.8.0"}
LOCKS = {"package-lock.json","yarn.lock","pnpm-lock.yaml","requirements.txt","poetry.lock","Pipfile.lock","uv.lock","go.mod","go.sum","Cargo.lock","Gemfile.lock","composer.lock","packages.lock.json","packages.config","project.assets.json"}
SKIP = {".git", ".hg", "node_modules", ".venv", "__pycache__", ".terraform"}
def stage(root, dest, name):
    size = count = 0
    projects, resolved, aliases = set(), set(), {}
    def fail(err):
        raise err
    for folder, dirs, files in os.walk(root, onerror=fail):
        dirs[:] = [d for d in dirs if d not in SKIP and not (Path(folder)/d).is_symlink()]
        for f in files:
            path = Path(folder)/f
            if path.is_symlink() or not path.is_file():
                continue
            if name=="osv":
                if path.suffix.lower() in {".csproj",".fsproj",".vbproj"}:
                    projects.add(path.parent)
                if f not in LOCKS and not f.endswith(".deps.json"):
                    continue
                if f in {"packages.lock.json","packages.config","project.assets.json"} or f.endswith(".deps.json"):
                    resolved.add(path.parent)
                    if f=="project.assets.json" and path.parent.name=="obj":
                        resolved.add(path.parent.parent)
                    if f.endswith(".deps.json"):
                        for parent in path.parents:
                            if parent==root:
                                break
                            if parent.name=="bin":
                                resolved.add(parent.parent)
                                break
            if name=="trivy" and not (f.startswith(("Dockerfile","Containerfile")) or path.suffix.lower() in (".yaml",".yml",".tf",".json")):
                continue
            if f in {".gitleaks.toml",".gitleaksignore",".trivyignore",".trivyignore.yaml","trivy.yaml","osv-scanner.toml"}:
                continue
            count += 1
            size += path.stat().st_size
            if size>150*1024**2 or count>15000:
                raise ValueError("LIMIT")
            target=dest/path.relative_to(root)
            target.parent.mkdir(parents=True, exist_ok=True)
            if name=="osv" and f=="project.assets.json":
                # Preserve resolved versions per target. The scanner reads NuGet lock files.
                if path.stat().st_size > 32*1024**2:
                    raise ValueError("LIMIT")
                assets=json.loads(path.read_text(encoding="utf-8-sig"))
                deps={}
                for framework, entries in assets["targets"].items():
                    packages={}
                    for key, item in entries.items():
                        if item.get("type")!="package":
                            continue
                        package,version=key.rsplit("/",1)
                        if not package or not version:
                            raise ValueError("INCOMPLETE")
                        packages[package]={"type":"Transitive","resolved":version}
                    if packages:
                        deps[framework]=packages
                if not deps:
                    raise ValueError("NO_INPUT")
                lock=target/"packages.lock.json"
                lock.parent.mkdir()
                aliases[lock.relative_to(dest).as_posix()]=path.relative_to(root).as_posix()
                lock.write_text(json.dumps({"version":1,"dependencies":deps}))
            else:
                shutil.copyfile(path,target)
    if projects-resolved:
        raise ValueError("NUGET_UNRESOLVED")
    if not count:
        raise ValueError("NO_INPUT")
    return count,aliases

def scan(name, root, tmp):
    dest=tmp/"project"
    count,aliases=stage(root,dest,name)
    env={"HOME":str(tmp),"PATH":"/usr/local/bin:/usr/bin:/bin","LANG":"C.UTF-8","OSV_SCANNER_LOCAL_DB_CACHE_DIRECTORY":"/opt/data"}
    out=tmp/"result.json"
    args={
        "gitleaks":["dir","--redact=100","--no-banner","--no-color","--report-format","json","--report-path",str(out),"project"],
        "trivy":["config","--disable-telemetry","--skip-check-update","--cache-dir",str(tmp/"cache"),"--format","json","--output",str(out),"project"],
        "osv":["scan","source","--offline","--format","json","--recursive","project"],
    }
    stamp=None
    if name=="osv":
        stamp=int(Path("/opt/db-date").read_text())
        if time.time()-stamp>14*86400:
            raise ValueError("STALE_DB")
    run=subprocess.run(["/opt/"+name,*args[name]],cwd=tmp,env=env,capture_output=True,timeout=205)
    if run.returncode not in ([0] if name=="trivy" else [0,1]):
        raise ValueError("RUN_FAILED")
    if name=="osv" and re.search(rb"(?i)failed to (load|open|read|scan)|no database|database not found|error loading",run.stderr):
        raise ValueError("INCOMPLETE")
    raw=json.loads(run.stdout if name=="osv" else out.read_bytes())
    findings=[]
    def add(rule,file,line,level,category,ref="",tags=()):
        rel=Path(file or "").as_posix().removeprefix(str(dest)+"/").removeprefix("project/")
        rel=aliases.get(rel,rel)
        if not re.fullmatch(r"[\w.:-]{1,70}",rule or ""):
            raise ValueError("INVALID_ID")
        findings.append(dict(ruleId=rule,file=rel,line=line,severity=level,category=category,ref=ref,tags=tags))
    if name=="gitleaks":
        for x in raw:
            add(x["RuleID"],x["File"],x["StartLine"],"high","secrets")
    elif name=="trivy":
        checked=0
        for x in raw.get("Results") or []:
            stats=x.get("MisconfSummary") or {}
            checked+=sum(stats.get(k,0) for k in ("Successes","Failures"))
            for v in x.get("Misconfigurations",[]):
                if v.get("Status","FAIL")=="FAIL":
                    add(v["ID"],x["Target"],v.get("CauseMetadata",{}).get("StartLine"),v["Severity"],"configuration")
        if not checked and not findings:
            raise ValueError("NO_INPUT")
    else:
        if raw.get("errors"):
            raise ValueError("INCOMPLETE")
        for x in raw["results"]:
            for p in x["packages"]:
                for v in p.get("vulnerabilities",[]):
                    meta=v.get("database_specific",{})
                    add(v["id"],x["source"]["path"],0,meta.get("severity"),"dependencies",p["package"]["name"],meta.get("cwe_ids",[]))
    if run.returncode and not findings:
        raise ValueError("INCOMPLETE")
    if len(findings)>500:
        raise ValueError("LIMIT")
    return dict(findings=findings,version=VERSIONS[name],files=count,db=stamp)
if __name__=="__main__":
    try:
        with tempfile.TemporaryDirectory(dir="/tmp") as d:
            print(json.dumps(scan(sys.argv[1],Path.cwd(),Path(d))))
    except Exception as e:
        allowed={"NUGET_UNRESOLVED","NO_INPUT","LIMIT","STALE_DB","INCOMPLETE","RUN_FAILED"}
        print(json.dumps({"error":str(e) if str(e) in allowed else "SCAN_FAILED"}))
        sys.exit(2)
