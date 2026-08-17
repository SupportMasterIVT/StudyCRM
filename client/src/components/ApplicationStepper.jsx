import { Check } from 'lucide-react';

// 6-milestone progress stepper for the Student dashboard — steps and status come
// straight from GET /api/students/me/dashboard's progressSteps (derived server-side
// from the real pipeline order, not reimplemented here). The glowing fill line's width
// is derived from how far through `steps` the student has actually reached, not a
// fixed number — it ends at the last non-upcoming step's node.
export default function ApplicationStepper({ steps }) {
  const lastReachedIndex = steps.reduce((acc, step, i) => (step.status !== 'upcoming' ? i : acc), -1);
  const fillPercent = steps.length > 1 ? Math.max(0, lastReachedIndex) / (steps.length - 1) * 100 : 0;

  return (
    <div className="sp-stepper">
      <div className="sp-stepper-track" />
      <div className="sp-stepper-fill" style={{ width: `${fillPercent}%` }} />
      {steps.map((step) => (
        <div key={step.name} className={`sp-stepper-step ${step.status}`}>
          <div className="sp-stepper-node">
            {step.status === 'complete' ? <Check size={17} /> : <span className="dot" />}
          </div>
          <div className="sp-stepper-label">{step.name}</div>
        </div>
      ))}
    </div>
  );
}
