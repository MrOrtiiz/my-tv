// Testhjälp: kör kalenderskriptets hulApply på {doc, ops} från stdin och skriver {res, doc} (phone_test.py:s låtsade skript).
var fs = require('fs'), vm = require('vm'), ctx = {};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../../kontor/kalender-script.gs', 'utf8'), ctx);
var inp = JSON.parse(fs.readFileSync(0, 'utf8'));
var doc = JSON.parse(JSON.stringify(inp.doc)), res = ctx.hulApply(doc, inp.ops, new Date());
process.stdout.write(JSON.stringify({res: JSON.parse(JSON.stringify(res)), doc: res.error ? inp.doc : doc}));
