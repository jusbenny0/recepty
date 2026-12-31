import { parseInstructionSteps } from "./steps";

export function chybaPostupu(text?: string | null) {
  if (text && text.length > 20000) return "Postup může mít nejvýš 20000 znaků";
  if (text && parseInstructionSteps(text).length > 200) return "Postup může mít nejvýš 200 kroků";
  return null;
}

export function delkaSuroviny({ name, amount, unit }: { name: string; amount: string; unit: string }) {
  return name.length <= 300 && amount.length <= 100 && unit.length <= 100;
}
