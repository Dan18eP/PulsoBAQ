import { createQvacClient, type QvacMessage, type QvacTool } from "./qvacClient.js";

export type CitizenTopic = "riesgo_barrio" | "lluvia_historica" | "guia_preventiva";

const toolNames: Record<CitizenTopic, string> = {
  riesgo_barrio: "consultar_riesgo_barrio",
  lluvia_historica: "consultar_alertas_zona",
  guia_preventiva: "guia_que_hacer",
};

export function createCitizenAssistant(client = createQvacClient()) {
  return async (topic: CitizenTopic, approvedFacts: readonly string[]) => {
    if (!approvedFacts.length) return { facts: [], source: "local" as const };
    const fallback = { facts: approvedFacts, source: "local" as const };
    const name = toolNames[topic];
    const tool: QvacTool = {
      type: "function",
      function: {
        name,
        description: "Obtiene datos territoriales agregados o acciones preventivas ya verificadas.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    };
    const messages: QvacMessage[] = [
      { role: "system", content: "Ayuda a organizar una respuesta accesible de PulsoBQ. Llama primero a la única herramienta disponible. Después devuelve solo JSON: {\"orden\":[0,1,...]}. Incluye cada índice exactamente una vez, en el orden más claro. No redactes hechos nuevos." },
      { role: "user", content: `Organiza la consulta ciudadana de tipo ${topic}.` },
    ];
    try {
      const requested = await client.complete(messages, [tool]);
      const call = requested.toolCalls[0];
      if (requested.toolCalls.length !== 1 || call?.function.name !== name) return fallback;
      const response = await client.complete([
        ...messages,
        { role: "assistant", content: requested.content, tool_calls: [call] },
        { role: "tool", tool_call_id: call.id, content: JSON.stringify(approvedFacts) },
      ]);
      if (!response.content || response.toolCalls.length) return fallback;
      const order: unknown = JSON.parse(response.content.trim()).orden;
      if (!Array.isArray(order) || order.length !== approvedFacts.length ||
        new Set(order).size !== approvedFacts.length ||
        order.some((index) => !Number.isInteger(index) || index < 0 || index >= approvedFacts.length)) {
        return fallback;
      }
      return { facts: order.map((index) => approvedFacts[index]), source: "qvac" as const };
    } catch {
      return fallback;
    }
  };
}
