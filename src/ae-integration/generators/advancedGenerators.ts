/**
 * ExtendScript, layer-style, and property-inspection generators.
 */

import {
  arrayToES3,
  colorToES3,
  escapeString,
  generateCompAccess,
  generateLayerAccess,
  generateProjectCheck,
  objectToES3
} from './helpers.js';

const LAYER_STYLES: Record<string, { key: string; menuCommand: string }> = {
  'Drop Shadow': { key: 'dropShadow', menuCommand: 'Drop Shadow' },
  'Inner Shadow': { key: 'innerShadow', menuCommand: 'Inner Shadow' },
  'Outer Glow': { key: 'outerGlow', menuCommand: 'Outer Glow' },
  'Inner Glow': { key: 'innerGlow', menuCommand: 'Inner Glow' },
  'Bevel and Emboss': { key: 'bevelEmboss', menuCommand: 'Bevel and Emboss' },
  Satin: { key: 'satin', menuCommand: 'Satin' },
  'Color Overlay': { key: 'solidFill', menuCommand: 'Color Overlay' },
  'Gradient Overlay': { key: 'gradientFill', menuCommand: 'Gradient Overlay' },
  Stroke: { key: 'frameFX', menuCommand: 'Stroke' }
};

/** Execute caller-supplied ExtendScript and return JSON-safe data/error details. */
export function generateExecuteExtendScript(params: { code: string }): string {
  return [
    '/* __AE_MCP_EXTENDSCRIPT_RESULT__ */',
    '(function () {',
    '  try {',
    '    var __aeMcpResult = (function () {',
    params.code,
    '    }).call(this);',
    '    var __aeMcpPayload = { __aeMcpExtendScript: true, success: true, result: __aeMcpResult };',
    '    if (typeof __aeMcpResult === "undefined") __aeMcpPayload.result = null;',
    '    return JSON.stringify(__aeMcpPayload);',
    '  } catch (__aeMcpError) {',
    '    var __aeMcpDetails = {',
    '      name: __aeMcpError && __aeMcpError.name ? String(__aeMcpError.name) : "Error",',
    '      message: __aeMcpError && __aeMcpError.message ? String(__aeMcpError.message) : String(__aeMcpError)',
    '    };',
    '    try { if (__aeMcpError.fileName) __aeMcpDetails.fileName = String(__aeMcpError.fileName); } catch (__ignoreFile) {}',
    '    try { if (__aeMcpError.line !== undefined) __aeMcpDetails.line = Number(__aeMcpError.line); } catch (__ignoreLine) {}',
    '    try { if (__aeMcpError.number !== undefined) __aeMcpDetails.number = Number(__aeMcpError.number); } catch (__ignoreNumber) {}',
    '    try { if (__aeMcpError.stack) __aeMcpDetails.stack = String(__aeMcpError.stack); } catch (__ignoreStack) {}',
    '    return JSON.stringify({ __aeMcpExtendScript: true, success: false, error: __aeMcpDetails });',
    '  }',
    '})();'
  ].join('\n');
}

/** Add a layer style if needed, then set style properties by name or matchName path. */
export function generateManageLayerStyle(params: {
  compId?: number;
  compName?: string;
  layerIndex?: number;
  layerName?: string;
  style: string;
  enabled?: boolean;
  properties?: Record<string, any>;
}): string {
  const style = LAYER_STYLES[params.style];
  if (!style) {
    throw new Error('Unsupported layer style: ' + params.style);
  }

  let script = '';
  script += generateProjectCheck();
  script += generateCompAccess(params.compId, params.compName);
  script += generateLayerAccess('comp', params.layerIndex, params.layerName);
  script += 'var __aeMcpStyles = layer.property("ADBE Layer Styles");\n';
  script += 'if (!__aeMcpStyles) throw new Error("Layer Styles group is unavailable on this layer");\n';
  script += 'function __aeMcpFindByNames(group, names) {\n';
  script += '  if (!group) return null;\n';
  script += '  for (var n = 0; n < names.length; n++) {\n';
  script += '    try { var direct = group.property(names[n]); if (direct) return direct; } catch (__ignoreDirect) {}\n';
  script += '  }\n';
  script += '  for (var i = 1; i <= group.numProperties; i++) {\n';
  script += '    var candidate = group.property(i);\n';
  script += '    for (var j = 0; j < names.length; j++) {\n';
  script += '      if (candidate.name === names[j] || candidate.matchName === names[j]) return candidate;\n';
  script += '    }\n';
  script += '    if (candidate.propertyType !== PropertyType.PROPERTY) {\n';
  script += '      var nested = __aeMcpFindByNames(candidate, names);\n';
  script += '      if (nested) return nested;\n';
  script += '    }\n';
  script += '  }\n';
  script += '  return null;\n';
  script += '}\n';
  script += 'function __aeMcpFindProperty(group, key) {\n';
  script += '  var parts = key.split("/");\n';
  script += '  var direct = group;\n';
  script += '  for (var p = 0; p < parts.length && direct; p++) {\n';
  script += '    try { direct = direct.property(parts[p]); } catch (__ignorePath) { direct = null; }\n';
  script += '  }\n';
  script += '  if (direct) return direct;\n';
  script += '  return __aeMcpFindByNames(group, [key]);\n';
  script += '}\n';
  script += 'var __aeMcpStyle = __aeMcpFindByNames(__aeMcpStyles, ["' + style.key + '", "' + escapeString(params.style) + '"]);\n';
  script += 'var __aeMcpIsEnabled = false;\n';
  script += 'try { __aeMcpIsEnabled = !!(__aeMcpStyle && __aeMcpStyle.enabled); } catch (__ignoreEnabled) {}\n';
  script += 'if (!__aeMcpStyle || !__aeMcpIsEnabled) {\n';
  script += '  var __aeMcpSelection = [];\n';
  script += '  try {\n';
  script += '    if (comp.openInViewer) comp.openInViewer();\n';
  script += '    for (var s = 1; s <= comp.numLayers; s++) {\n';
  script += '      __aeMcpSelection[s] = comp.layer(s).selected;\n';
  script += '      comp.layer(s).selected = false;\n';
  script += '    }\n';
  script += '    layer.selected = true;\n';
  script += '    var __aeMcpCommand = app.findMenuCommandId("' + style.menuCommand + '");\n';
  script += '    if (!__aeMcpCommand) throw new Error("Layer Style menu command not found: ' + style.menuCommand + '");\n';
  script += '    app.executeCommand(__aeMcpCommand);\n';
  script += '  } finally {\n';
  script += '    for (var r = 1; r <= comp.numLayers; r++) comp.layer(r).selected = !!__aeMcpSelection[r];\n';
  script += '  }\n';
  script += '  __aeMcpStyles = layer.property("ADBE Layer Styles");\n';
  script += '  __aeMcpStyle = __aeMcpFindByNames(__aeMcpStyles, ["' + style.key + '", "' + escapeString(params.style) + '"]);\n';
  script += '  if (!__aeMcpStyle) throw new Error("After Effects did not expose the requested Layer Style: ' + escapeString(params.style) + '");\n';
  script += '}\n';

  if (params.enabled !== undefined) {
    script += 'if (__aeMcpStyle) __aeMcpStyle.enabled = ' + String(params.enabled) + ';\n';
    script += 'else throw new Error("Could not find the Layer Style enabled property");\n';
  }

  const properties = params.properties || {};
  const applied: string[] = [];
  for (const propertyName in properties) {
    if (!Object.prototype.hasOwnProperty.call(properties, propertyName)) continue;
    const value = properties[propertyName];
    let valueExpression: string;
    if (Array.isArray(value)) {
      valueExpression = arrayToES3(value);
    } else if (value && typeof value === 'object' && typeof value.r === 'number' &&
      typeof value.g === 'number' && typeof value.b === 'number') {
      valueExpression = colorToES3(value);
    } else if (value && typeof value === 'object') {
      valueExpression = objectToES3(value);
    } else if (typeof value === 'string') {
      valueExpression = '"' + escapeString(value) + '"';
    } else {
      valueExpression = String(value);
    }
    script += 'var __aeMcpProperty = __aeMcpFindProperty(__aeMcpStyles, "' + escapeString(propertyName) + '");\n';
    script += 'if (!__aeMcpProperty) throw new Error("Layer Style property not found: ' + escapeString(propertyName) + '");\n';
    script += '__aeMcpProperty.setValue(' + valueExpression + ');\n';
    applied.push(propertyName);
  }

  const appliedProperties = applied.reduce((result, name) => {
    result[name] = true;
    return result;
  }, {} as Record<string, boolean>);
  script += '({ style: "' + escapeString(params.style) + '", enabled: ' +
    (params.enabled !== undefined ? String(params.enabled) : 'true') +
    ', properties: ' + objectToES3(appliedProperties) + ' });\n';
  return script;
}

/** Inspect a layer or one of its effects recursively, including AE match names. */
export function generateInspectProperties(params: {
  compId?: number;
  compName?: string;
  layerIndex?: number;
  layerName?: string;
  effectIndex?: number;
  effectName?: string;
  includeValues?: boolean;
  maxDepth?: number;
}): string {
  let script = '';
  script += generateProjectCheck();
  script += generateCompAccess(params.compId, params.compName);
  script += generateLayerAccess('comp', params.layerIndex, params.layerName);
  script += 'var __aeMcpTarget = layer;\n';
  script += 'var __aeMcpTargetType = "layer";\n';

  if (params.effectIndex !== undefined || params.effectName !== undefined) {
    script += 'var __aeMcpEffects = layer.property("ADBE Effect Parade");\n';
    script += 'if (!__aeMcpEffects) throw new Error("Layer has no Effects group");\n';
    if (params.effectIndex !== undefined) {
      script += 'var __aeMcpEffect = __aeMcpEffects.property(' + params.effectIndex + ');\n';
    } else {
      script += 'var __aeMcpEffect = null;\n';
      script += 'for (var e = 1; e <= __aeMcpEffects.numProperties; e++) {\n';
      script += '  var candidateEffect = __aeMcpEffects.property(e);\n';
      script += '  if (candidateEffect.name === "' + escapeString(params.effectName!) + '" || candidateEffect.matchName === "' + escapeString(params.effectName!) + '") { __aeMcpEffect = candidateEffect; break; }\n';
      script += '}\n';
    }
    script += 'if (!__aeMcpEffect) throw new Error("Effect not found on layer");\n';
    script += '__aeMcpTarget = __aeMcpEffect;\n';
    script += '__aeMcpTargetType = "effect";\n';
  }

  const includeValues = params.includeValues !== false;
  const maxDepth = params.maxDepth === undefined ? 64 : params.maxDepth;
  script += 'var __aeMcpNodeCount = 0;\n';
  script += 'function __aeMcpSafeValue(value, depth) {\n';
  script += '  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;\n';
  script += '  if (value instanceof Array) { var arrayValue = []; for (var a = 0; a < value.length; a++) arrayValue.push(__aeMcpSafeValue(value[a], depth + 1)); return arrayValue; }\n';
  script += '  if (typeof value === "object") {\n';
  script += '    try { if (typeof value.text === "string") return { text: value.text, font: value.font, fontSize: value.fontSize }; } catch (__ignoreText) {}\n';
  script += '    if (depth < 2) { var objectValue = {}; for (var key in value) { try { if (Object.prototype.hasOwnProperty.call(value, key) && typeof value[key] !== "function") objectValue[key] = __aeMcpSafeValue(value[key], depth + 1); } catch (__ignoreValue) {} } return objectValue; }\n';
  script += '    try { return String(value); } catch (__ignoreString) { return "[unavailable object value]"; }\n';
  script += '  }\n';
  script += '  return String(value);\n';
  script += '}\n';
  script += 'function __aeMcpInspect(prop, depth) {\n';
  script += '  __aeMcpNodeCount++;\n';
  script += '  var node = { name: String(prop.name), matchName: String(prop.matchName), propertyType: String(prop.propertyType), propertyIndex: prop.propertyIndex };\n';
  script += '  if (prop.propertyType === PropertyType.PROPERTY) {\n';
  if (includeValues) {
    script += '    try { node.value = __aeMcpSafeValue(prop.value, 0); } catch (__ignorePropertyValue) { node.valueError = String(__ignorePropertyValue); }\n';
  }
  script += '    try { node.numKeys = prop.numKeys; } catch (__ignoreKeys) {}\n';
  script += '  } else {\n';
  script += '    node.properties = [];\n';
  script += '    if (depth >= ' + maxDepth + ') { node.truncated = prop.numProperties > 0; }\n';
  script += '    else { for (var i = 1; i <= prop.numProperties; i++) node.properties.push(__aeMcpInspect(prop.property(i), depth + 1)); }\n';
  script += '  }\n';
  script += '  return node;\n';
  script += '}\n';
  script += 'var __aeMcpTree = __aeMcpInspect(__aeMcpTarget, 0);\n';
  script += '({ targetType: __aeMcpTargetType, layer: layer.name, effect: __aeMcpTargetType === "effect" ? __aeMcpTarget.name : null, maxDepth: ' + maxDepth + ', nodeCount: __aeMcpNodeCount, tree: __aeMcpTree });\n';
  return script;
}