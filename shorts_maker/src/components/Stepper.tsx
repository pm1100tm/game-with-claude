'use client'
export const STEPS = [['topic', '소재'], ['script', '대본'], ['edit', '장면'], ['export', '완성']] as const
export type Step = (typeof STEPS)[number][0]

export function Stepper({ step, onStep, hasScenes }: { step: Step; onStep: (s: Step) => void; hasScenes: boolean }) {
  return (
    <nav className="steps" aria-label="제작 단계">
      {STEPS.map(([id, label], i) => (
        <button key={id} aria-current={step === id ? 'step' : undefined} disabled={i > 1 && !hasScenes} onClick={() => onStep(id)}>{i + 1}. {label}</button>
      ))}
    </nav>
  )
}
