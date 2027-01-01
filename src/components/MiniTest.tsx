import { useState } from "react";
import { QUIZ, readAprendizaje, saveAprendizaje, scoreQuiz } from "../game/aprendizaje";

export function MiniTest({ which, onClose }: { which: "before" | "after"; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  const done = answers.length >= QUIZ.length;
  const score = done ? scoreQuiz(answers) : 0;
  const question = QUIZ[index];
  const saved = readAprendizaje();

  function choose(option: number) {
    if (picked != null) return;
    setPicked(option);
  }

  function next() {
    if (picked == null) return;
    const nextAnswers = [...answers, picked];
    setAnswers(nextAnswers);
    setPicked(null);
    if (nextAnswers.length >= QUIZ.length) saveAprendizaje(which, scoreQuiz(nextAnswers));
    else setIndex((value) => value + 1);
  }

  return (
    <main className="picker mini-test" data-testid="mini-test">
      <p className="kicker">Mini test opcional · {which === "before" ? "antes de jugar" : "después del mandato"}</p>
      <h1>{done ? `${score} de 5` : `Pregunta ${index + 1} de 5`}</h1>
      <p className="fine">Se guarda solo en este navegador. Sirve para ver si el juego enseñó algo. No es una nota oficial.</p>
      {!done && question && (
        <article className="factcard">
          <strong>{question.prompt}</strong>
          <div className="choice-row wrap">
            {question.options.map((option, optionIndex) => (
              <button key={option} className={picked === optionIndex ? "on" : ""} onClick={() => choose(optionIndex)}>{option}</button>
            ))}
          </div>
          {picked != null && (
            <>
              <p>{picked === question.answer ? "Bien." : "Casi."} {question.why}</p>
              <button className="primary" onClick={next}>{index === QUIZ.length - 1 ? "Ver resultado" : "Siguiente"}</button>
            </>
          )}
        </article>
      )}
      {done && (
        <article className="factcard">
          <p>Antes: {saved.before ?? "sin dato"} · Después: {which === "after" ? score : (saved.after ?? "sin dato")}</p>
          {saved.before != null && which === "after" && (
            <p>{score > saved.before ? "Subiste respecto al test de entrada." : score === saved.before ? "Quedaste igual que al entrar." : "Esta vez el puntaje bajó. Puedes repetir el mandato."}</p>
          )}
          <button className="primary" onClick={onClose}>Seguir</button>
        </article>
      )}
      {!done && <button className="ghost" onClick={onClose}>Saltar el test</button>}
    </main>
  );
}
