/** Categoría sugerida (por nombre, sin tildes ni mayúsculas) según palabras del comercio. */
const RULES: { category: string; pattern: RegExp }[] = [
  { category: "transporte", pattern: /\b(uber|bolt|yango|cabify|indriver|petrobras|shell|copetrol|puma|axion|enex|texaco|estacion de servicio)\b/ },
  { category: "supermercado", pattern: /(supermerc|superseis|stock|salemma|biggie|casa rica|fortis|hiper|minimarket|autoservicio)/ },
  { category: "salud", pattern: /(farmacia|farma|catedral|clinica|sanatorio|laborator|medic|optica|dental|odont)/ },
  { category: "suscripciones", pattern: /(netflix|spotify|youtube|icloud|apple\.com|itunes|disney|hbo|prime video|openai|chatgpt|google (one|play))/ },
  { category: "servicios", pattern: /\b(ande|essap|copaco|tigo|claro|personal|vox)\b/ },
  { category: "comida", pattern: /(burger|pizza|resto|cafe|bistro|panader|pasteler|delivery|pedidosya|mcdonald|subway|pollo|helader|sushi|parrilla|grill|lomit|empanad)/ },
  { category: "salidas", pattern: /\b(bar|pub|disco|club|lounge|cerveceria|boliche)\b/ },
  { category: "ocio", pattern: /(cine|steam|playstation|xbox|juego|parque)/ },
];

/** Categoría por la que se cae cuando no se reconoce el comercio (fácil de corregir después). */
export const FALLBACK_CATEGORY = "ocio";

export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Nombre de categoría sugerido por palabras clave, o null si ninguna coincide. */
export function suggestCategoryName(merchant: string): string | null {
  const text = normalize(merchant);
  return RULES.find((rule) => rule.pattern.test(text))?.category ?? null;
}
