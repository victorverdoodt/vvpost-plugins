import pathlib
import time
import urllib.request
for ecosystem in ("PyPI","npm","Go","crates.io","RubyGems","Packagist","NuGet"):
    folder=pathlib.Path("/opt/data/osv-scalibr",ecosystem)
    folder.mkdir(parents=True,exist_ok=True)
    with urllib.request.urlopen("https://osv-vulnerabilities.storage.googleapis.com/"+ecosystem+"/all.zip",timeout=90) as response:
        import shutil
        with (folder/"all.zip").open("wb") as target:
            shutil.copyfileobj(response,target)
pathlib.Path("/opt/db-date").write_text(str(int(time.time())))
