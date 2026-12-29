import { profiles } from "./sim.js";
const fields = {
  title: { type: "string" },
  profile: { type: "string", enum: Object.keys(profiles) },
  replicas: { type: "integer" },
  shards: { type: "integer" },
  cache: { type: "boolean" },
  reason: { type: "string" },
};
const schema = {
  type: "object",
  properties: fields,
  required: Object.keys(fields),
  additionalProperties: false,
};
export function validate(p) {
  if (
    !p ||
    !Object.hasOwn(profiles, p.profile) ||
    typeof p.profile !== "string" ||
    typeof p.cache !== "boolean"
  )
    throw Error("profile");
  for (const [k, max] of [
    ["replicas", 12],
    ["shards", 6],
  ])
    if (!Number.isInteger(p[k]) || p[k] < 1 || p[k] > max) throw Error(k);
  for (const [k, max] of [
    ["title", 60],
    ["reason", 500],
  ])
    if (typeof p[k] !== "string" || !p[k].trim() || p[k].length > max)
      throw Error(k);
  return Object.fromEntries(Object.keys(fields).map((k) => [k, p[k]]));
}
export function preset(prompt) {
  const profile = /exam|quiz|class|student|school|course|learning/i.test(prompt)
    ? "education"
    : /shop|sale|cart|order|store|commerce|ticket/i.test(prompt)
      ? "commerce"
      : /video|stream|movie|music|live match/i.test(prompt)
        ? "streaming"
        : /llm|chatbot|inference|assistant|\bai\b|rag\b/i.test(prompt)
          ? "inference"
          : "social";
  const [title, replicas, shards, cache, reason] = {
    streaming: [
      "Live streaming",
      3,
      1,
      true,
      "Cache repeated catalog reads at the edge. This models metadata requests, not video bandwidth.",
    ],
    education: [
      "Exam results",
      3,
      1,
      true,
      "Cache public course metadata. Keep individual scores and submissions out of shared caches.",
    ],
    commerce: [
      "Flash sale",
      4,
      2,
      true,
      "Cache product listings while checkout and inventory writes reach the order database.",
    ],
    inference: [
      "AI assistant",
      5,
      1,
      false,
      "Unique prompts need compute. Keep private responses out of the shared cache.",
    ],
    social: [
      "Social feed",
      3,
      2,
      true,
      "Cache public posts. Writes and personalized reads still use the backing store.",
    ],
  }[profile];
  return { title, profile, replicas, shards, cache, reason };
}

export async function ready(){
  try {return await globalThis.LanguageModel?.availability() === 'available'} catch {return false}
}
export async function suggest(prompt,load,useAI){
 if(!prompt.trim())throw Error('Enter an app idea first.')
 if(!useAI)return {mode:'demo',plan:preset(prompt)}
 let session
 try{
  session=await globalThis.LanguageModel.create()
  const response=await session.prompt('Select a cloud workload for this simulation. Return only JSON with title under 50 characters, profile from education, commerce, streaming, inference or social, replicas 1 to 12, shards 1 to 6, cache boolean and reason under 300 characters. Cache public reads only. Input data '+JSON.stringify({prompt,load}),{responseConstraint:schema})
  return {mode:'device',plan:validate(JSON.parse(response))}
 }catch{return {mode:'demo',plan:preset(prompt),fallback:true}}
 finally{session?.destroy?.()}
}
