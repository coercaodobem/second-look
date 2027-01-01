"""Run the real CLI in a fresh workspace. Only allowlisted stage names leave this process."""
from pathlib import Path
import tempfile, os, subprocess, json, sys
from fi_instrumentation import register
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

root=Path(__file__).resolve().parents[1]
exporter=InMemorySpanExporter()
provider=register(project_name='second-look',span_exporter=exporter,verbose=False,batch=False)
tracer=provider.get_tracer('second-look.cli')
slug=sys.argv[1]
with tempfile.TemporaryDirectory() as work, tracer.start_as_current_span('Second Look') as run:
    env={'PATH':os.environ['PATH'],'HOME':work,'OLLAMA_HOST':'http://127.0.0.1:11434'}
    proc=subprocess.Popen(['node',str(root/'run.mjs'),slug],cwd=work,env=env,stdout=subprocess.PIPE,text=True)
    def until(prefix):
        for line in proc.stdout:
            if line.startswith(prefix):return line.strip()
        raise RuntimeError('Incomplete stage: '+prefix)
    with tracer.start_as_current_span('Persist request'):until('Saved request:')
    with tracer.start_as_current_span('Fetch, reconcile and queue'):until(slug+' queued ')
    with tracer.start_as_current_span('Omega dispatch'):until('running ')
    with tracer.start_as_current_span('Local inference and verification'):result=until(slug+' ')
    with tracer.start_as_current_span('Read back evidence') as span:
        assert proc.wait(timeout=140)==0
        folder=Path(work)/'.secondlook'
        latest=json.loads((folder/'latest.json').read_text())
        assert not latest['errors'] and not latest['pending']
        row,=latest['reports']
        receipt=json.loads((folder/row['report']).read_text())
        assert result.split()[1]==row['decision']==receipt['decision']
        span.set_attribute('decision',row['decision'])
        span.set_attribute('agreed',receipt['modelAgreed'])
provider.force_flush()
spans=exporter.get_finished_spans()
assert len(spans)==6 and len({s.context.trace_id for s in spans})==1
print(json.dumps([dict(trace=format(s.context.trace_id,'032x'),stage=s.name,elapsed_ms=round((s.end_time-s.start_time)/1e6,2),data=dict(s.attributes or {})) for s in spans],indent=2))
provider.shutdown()
