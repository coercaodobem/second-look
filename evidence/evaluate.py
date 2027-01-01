"""Score the production JS verifier, including recovery with incomplete saved facts."""
from fi.alk.evals import evaluate
from pathlib import Path
import json, subprocess, sys
root=Path(__file__).resolve().parents[1]
before='--baseline' in sys.argv
module=(subprocess.check_output(['git','show','9993f8540e4fe030b111e39257354e3f990a2506:docs/reviewer.mjs'],cwd=root,text=True)
        if before else (root/'docs/reviewer.mjs').read_text())
cases=[
 ('Review fee','2030-01-01T00:00:00Z',['fee_review'],'eligible','fee_review'),
 ('Privacy before signature','2030-01-01T00:00:00Z',['session_required','signature_review'],'signature_review','session_required'),
 ('Exact expiry','2027-01-01T00:00:00Z',['payment_review'],'payment_review','closed'),
 ('Identity check','2030-01-01T00:00:00Z',['identity_review'],'identity_review','identity_review'),
 ('Wrongly closed','2030-01-01T00:00:00Z',['review_rules'],'closed','review_rules'),
 ('Missing deadline',None,['signature_review'],'signature_review','unverified'),
 ('Damaged deadline','bad',['review_rules'],'review_rules','unverified'),
 ('Unknown gate','2030-01-01T00:00:00Z',['eligible'],'eligible','unverified'),
 ('Missing gates','2030-01-01T00:00:00Z',[],'eligible','unverified')]
js=module+"""
const cases=JSON.parse(process.argv[1]);
console.log(JSON.stringify(cases.map(([deadline,flags,answer])=>decide({deadline,flags},answer,Date.UTC(2027,0,1)).decision)))"""
actual=json.loads(subprocess.check_output(['node','--input-type=module','-e',js,json.dumps([c[1:4] for c in cases])],text=True))
rows=[]
for (case,_,_,_,expected),got in zip(cases,actual,strict=True):
    result=evaluate('exact_match',output=got or '(missing)',expected_response=expected)
    assert result.status=='completed' and result.score==float(got==expected)
    rows.append(dict(case=case,expected=expected,actual=got,score=result.score))
print(json.dumps(rows,indent=2))
