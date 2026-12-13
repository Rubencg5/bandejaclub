/**
 * Cuestionario de nivel inicial: cada respuesta apunta a un nivel y la técnica
 * pesa el doble que la experiencia. Solo fija el punto de partida; después el
 * nivel lo mueven los partidos confirmados.
 */
export interface QuizQuestion {
  id: string;
  title: string;
  /** Peso de la pregunta en la media; 0 = suma directa (bonus). */
  weight: number;
  options: { label: string; value: number }[];
}

export const LEVEL_QUIZ: QuizQuestion[] = [
  {
    id: "tiempo",
    title: "¿Cuánto tiempo llevas jugando al pádel?",
    weight: 1,
    options: [
      { label: "Menos de 6 meses", value: 1.5 },
      { label: "Entre 6 meses y 2 años", value: 2.5 },
      { label: "Entre 2 y 5 años", value: 3.5 },
      { label: "Más de 5 años", value: 4.5 },
    ],
  },
  {
    id: "frecuencia",
    title: "¿Cada cuánto juegas?",
    weight: 1,
    options: [
      { label: "De vez en cuando", value: 2 },
      { label: "Una vez por semana", value: 3 },
      { label: "Dos o tres veces por semana", value: 4 },
      { label: "Cuatro o más veces por semana", value: 4.75 },
    ],
  },
  {
    id: "competicion",
    title: "¿Has dado clases o competido?",
    weight: 1,
    options: [
      { label: "Nunca, solo partidos con amigos", value: 2 },
      { label: "He dado alguna clase suelta", value: 3 },
      { label: "Clases regulares o ligas de club", value: 4 },
      { label: "Torneos federados o por dinero", value: 5.5 },
    ],
  },
  {
    id: "fondo",
    title: "Desde el fondo y con las paredes…",
    weight: 2,
    options: [
      { label: "Me cuesta pasar la bola con regularidad", value: 1.5 },
      { label: "Devuelvo las fáciles, pero la pared me complica", value: 2.5 },
      { label: "Uso la pared de fondo con control", value: 3.5 },
      { label: "Saco dobles paredes y tiro contrapared", value: 4.5 },
      { label: "Defiendo bajo presión con globos profundos y chiquitas", value: 5.5 },
    ],
  },
  {
    id: "red",
    title: "En la red…",
    weight: 2,
    options: [
      { label: "Casi nunca subo", value: 1.5 },
      { label: "Subo, pero fallo bastantes voleas", value: 2.5 },
      { label: "Voleo con dirección a donde quiero", value: 3.5 },
      { label: "Mantengo la red y cierro puntos con la volea", value: 4.5 },
      { label: "Domino la red con cambios de ritmo y bloqueos", value: 5.5 },
    ],
  },
  {
    id: "remate",
    title: "Cuando te tiran un globo…",
    weight: 2,
    options: [
      { label: "La dejo botar o la devuelvo como puedo", value: 1.5 },
      { label: "Remato, pero sin fuerza ni dirección", value: 2.5 },
      { label: "Hago bandeja para no perder la red", value: 3.5 },
      { label: "Uso víbora y a veces la saco por tres", value: 4.5 },
      { label: "La saco por tres o por cuatro con regularidad", value: 5.5 },
    ],
  },
  {
    id: "raqueta",
    title: "¿Vienes de otro deporte de raqueta (tenis, squash…)?",
    weight: 0,
    options: [
      { label: "No", value: 0 },
      { label: "Sí, a nivel aficionado", value: 0.2 },
      { label: "Sí, he competido", value: 0.4 },
    ],
  },
];

export const QUIZ_MIN_LEVEL = 1;
export const QUIZ_MAX_LEVEL = 6;

/** answers[i] es el índice de la opción elegida en LEVEL_QUIZ[i]; null si falta alguna. */
export function quizLevel(answers: number[]): number | null {
  let sum = 0;
  let weights = 0;
  let bonus = 0;
  for (const [i, question] of LEVEL_QUIZ.entries()) {
    const option = question.options[answers[i] ?? -1];
    if (!option) return null;
    if (question.weight === 0) bonus += option.value;
    else {
      sum += option.value * question.weight;
      weights += question.weight;
    }
  }
  const level = Math.round((sum / weights + bonus) * 10) / 10;
  return Math.min(QUIZ_MAX_LEVEL, Math.max(QUIZ_MIN_LEVEL, level));
}

/** El cuestionario solo fija el nivel mientras no haya partidos puntuados. */
export function canTakeLevelQuiz(ratedMatches: number): boolean {
  return ratedMatches === 0;
}
