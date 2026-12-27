/** Surovina, na kterou ukazuje ruční volba u kroku: podle názvu, ne podle pořadí. */
export interface OdkazSuroviny {
  name: string;
  group?: string;
  /** "množství jednotka", rozliší dvě suroviny stejného jména */
  amount?: string;
}

/** Ruční volby u jednoho kroku; krok se pozná podle svého textu. */
export interface VazbaKroku {
  step: string;
  /** kolikátý výskyt stejného textu (od 0) */
  nth?: number;
  add: OdkazSuroviny[];
  remove: OdkazSuroviny[];
}

export interface VazbyKroku {
  version: 1;
  steps: VazbaKroku[];
}
