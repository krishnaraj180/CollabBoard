const { isKnownPermission } = require("../config/permissionCatalog");

function validateWorkflowTemplate(template) {
  if (!template || !Array.isArray(template.stages) || template.stages.length === 0) throw new TypeError("A workflow template requires stages");
  const stages = new Map();
  for (const stage of template.stages) {
    if (!stage?.key || stages.has(stage.key)) throw new TypeError(`Workflow stage keys must be unique: ${stage?.key || "missing"}`);
    if (!isKnownPermission(stage.requiredPermission)) throw new TypeError(`Unknown workflow permission: ${stage.requiredPermission}`);
    stages.set(stage.key, stage);
  }
  const edges = new Map([...stages.keys()].map((key) => [key, []]));
  for (const stage of template.stages) {
    for (const transition of stage.allowedTransitions || []) {
      if (!transition.action || (!stages.has(transition.targetStage) && transition.targetStage !== "__previous__")) throw new TypeError(`Workflow transition from ${stage.key} targets an unknown stage`);
      if (transition.targetStage === "__previous__") continue;
      edges.get(stage.key).push(transition.targetStage);
    }
  }
  const start = template.startStage || template.stages[0].key;
  const reachable = new Set();
  const visit = (key) => { if (reachable.has(key)) return; reachable.add(key); edges.get(key).forEach(visit); };
  visit(start);
  for (const stage of template.stages) if (!reachable.has(stage.key) && !stage.optional) throw new TypeError(`Workflow stage is unreachable: ${stage.key}`);

  const canExit = new Map();
  const exits = (key, visiting = new Set()) => {
    if (canExit.has(key)) return canExit.get(key);
    if (visiting.has(key)) return false;
    const next = edges.get(key);
    if (!next.length) { canExit.set(key, true); return true; }
    const result = next.some((target) => exits(target, new Set([...visiting, key])));
    canExit.set(key, result);
    return result;
  };
  for (const key of reachable) if (!exits(key)) throw new TypeError(`Workflow cycle has no exit: ${key}`);
  return template;
}

module.exports = { validateWorkflowTemplate };
