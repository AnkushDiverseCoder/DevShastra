// Python runner: a module Web Worker that runs code with Pyodide (CPython in WebAssembly), served from /pyodide/.
// It lives in public/ as plain JavaScript because Pyodide refuses classic workers, and the bundler builds its
// own workers as classic ones. Protocol: src/lib/learn/run/protocol.ts. Started by src/lib/learn/run/runner.ts.
// Each run gets fresh globals and its own stdin/stdout, so runs do not leak into each other.

import { createApi, REQUESTS_PY, requestJson } from "./rest-mock.mjs";

const MAX_OUTPUT = 4 * 1024 * 1024; // keep in step with protocol.ts
let api = null; // the REST sandbox for the current run, if any

const HARNESS = `
import io, sys, traceback, types

def __ds_requests(source):
    import _ds_rest
    module = types.ModuleType("requests")
    exec(compile(source, "requests.py", "exec"), module.__dict__)
    module._transport = _ds_rest.request
    return module

def __ds_run(code, data, requests_source=None):
    stdin = io.TextIOWrapper(io.BytesIO(data.encode("utf-8")), encoding="utf-8")
    out, err = io.BytesIO(), io.BytesIO()
    stdout = io.TextIOWrapper(out, encoding="utf-8", write_through=True)
    stderr = io.TextIOWrapper(err, encoding="utf-8", write_through=True)
    saved = sys.stdin, sys.stdout, sys.stderr
    saved_requests = sys.modules.pop("requests", None)
    if requests_source is not None:
        sys.modules["requests"] = __ds_requests(requests_source)
    sys.stdin, sys.stdout, sys.stderr = stdin, stdout, stderr
    status = "ok"
    try:
        try:
            compiled = compile(code, "solution.py", "exec")
        except SyntaxError as e:
            status = "compile_error"
            stderr.write("".join(traceback.format_exception_only(type(e), e)))
        else:
            try:
                exec(compiled, {"__name__": "__main__", "__builtins__": __builtins__})
            except SystemExit as e:
                if e.code not in (None, 0):
                    status = "runtime_error"
            except BaseException as e:
                status = "runtime_error"
                stderr.write("".join(traceback.format_exception(type(e), e, e.__traceback__.tb_next)))
    finally:
        sys.stdin, sys.stdout, sys.stderr = saved
        sys.modules.pop("requests", None)
        if saved_requests is not None:
            sys.modules["requests"] = saved_requests
    return status, out.getvalue().decode("utf-8", "replace"), err.getvalue().decode("utf-8", "replace")[-20000:]
`;

async function load() {
  const { loadPyodide } = await import("/pyodide/pyodide.mjs");
  const py = await loadPyodide({ indexURL: "/pyodide/" });
  py.registerJsModule("_ds_rest", { request: (method, url) => requestJson(api, method, url) });
  py.runPython(HARNESS);
  return py;
}

const ready = load();
ready.then(
  () => self.postMessage({ type: "ready" }),
  (e) => self.postMessage({ type: "load_error", message: e instanceof Error ? e.message : String(e) }),
);

self.onmessage = async (e) => {
  const { id, code, input, rest } = e.data;
  const py = await ready;
  const run = py.globals.get("__ds_run");
  if (rest) {
    try {
      api = createApi(input);
    } catch (err) {
      self.postMessage({ type: "result", id, status: "runtime_error", stdout: "", stderr: err.message, timeMs: 0 });
      return;
    }
  }
  const started = performance.now();
  const result = rest ? run(code, "", REQUESTS_PY) : run(code, input);
  api = null;
  const timeMs = Math.round(performance.now() - started);
  const [status, stdout, stderr] = result.toJs();
  result.destroy();
  const over = stdout.length > MAX_OUTPUT;
  self.postMessage({ type: "result", id, status: over ? "output_limit" : status, stdout: over ? "" : stdout, stderr, timeMs });
};
