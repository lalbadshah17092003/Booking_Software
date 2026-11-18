const fs = require('fs');
const path = 'backend/server.js';
let text = fs.readFileSync(path, 'utf-8');
const old = `    if (!finalHodEmail) {
      return res.status(400).json({ error: "Head not found for department" });
    }

    // Determine initial approval stage based on department flow helper in your file
    const flow = approvalFlowForDepartment(department); // uses same logic used for Annexure-1
    const currentStage = flow[0];

    const newReq = new AssetRequest({`;
const repl = `    if (!finalHodEmail) {
      return res.status(400).json({ error: "Head not found for department" });
    }

    // Determine initial approval stage based on department flow helper in your file
    const flow = approvalFlowForDepartment(department); // uses same logic used for Annexure-1
    const currentStage = flow[0];

    // Generate unique request number for ASSET requests
    const requestNumber = await generateRequestNumber("AST");

    const newReq = new AssetRequest({
      requestNumber,`;
let count = 0;
let idx = text.indexOf(old);
while (idx !== -1 && count < 2) {
  text = text.slice(0, idx) + repl + text.slice(idx + old.length);
  count++;
  idx = text.indexOf(old, idx + repl.length);
}
fs.writeFileSync(path, text, 'utf-8');
console.log('Replaced', count, 'occurrences');
