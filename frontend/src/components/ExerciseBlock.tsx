/**
 * One exercise within a workout: its logged sets plus a quick-add row.
 *
 * The quick-add row carries the previous set's weight and reps forward, so
 * repeated sets at the same load are one tap.
 */
import { useMemo, useState } from 'react';
import type { WorkoutExercise } from '../types';
import { SetRow } from './SetRow';
import { useSettingsContext } from '../hooks/useSettings';
import { useExerciseHistory } from '../hooks/useWorkouts';
import { estimated1RM, rtsPercentage, totalReps } from '../utils/e1rm';
import { Badge, Button, ErrorBanner } from './ui';
import { formatDate, formatRPE, formatVolume, formatWeight } from '../utils/formatting';

interface Props {
  workoutExercise: WorkoutExercise;
  onLogSet: (
    workoutExerciseId: number,
    input: { weight: number; reps: number; isWarmup: boolean; rpe?: number | null; notes?: string },
  ) => void;
  onUpdateSet: (
    workoutExerciseId: number,
    id: number,
    patch: { weight: number; reps: number; rpe?: number | null },
  ) => void;
  onDeleteSet: (workoutExerciseId: number, id: number) => void;
  onRemove: (workoutExerciseId: number) => void;
  savingSetId?: number;
  logging?: boolean;
}

export function ExerciseBlock({
  workoutExercise,
  onLogSet,
  onUpdateSet,
  onDeleteSet,
  onRemove,
  savingSetId,
  logging,
}: Props) {
  const { formula, rpeEnabled } = useSettingsContext();
  // Show the RPE field whenever capture is enabled; the formula only decides
  // whether RPE feeds the e1RM estimate, not whether the field appears.
  const showRPE = rpeEnabled;

  const working = workoutExercise.sets.filter((s) => !s.isWarmup);

  // Seed the quick-add from the last working set, which is what you repeat most.
  const last = working[working.length - 1];
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const [rpe, setRpe] = useState('');
  const [notes, setNotes] = useState('');
  const [isWarmup, setIsWarmup] = useState(false);
  const [error, setError] = useState<string>();
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const [targetReps, setTargetReps] = useState('5');
  const [targetRpe, setTargetRpe] = useState('8');
  const { data: exerciseHistory, isLoading: loadingHistory, error: historyError } = useExerciseHistory(
    workoutExercise.exerciseId,
    suggestionOpen,
  );

  const targetRepsNumber = Number(targetReps);
  const targetRpeNumber = Number(targetRpe);
  const validTarget = Number.isInteger(targetRepsNumber) && targetRepsNumber >= 1 && targetRepsNumber <= 30 &&
    Number.isFinite(targetRpeNumber) && targetRpeNumber >= 1 && targetRpeNumber <= 10;
  const suggestions = useMemo(() => {
    if (!validTarget) return [];

    const targetEffort = totalReps(targetRepsNumber, targetRpeNumber);
    const targetPercentage = rtsPercentage(targetEffort);

    return (exerciseHistory ?? [])
      .filter((set) => set.workoutId !== workoutExercise.workoutId)
      .map((set) => {
        const priorRpe = set.rpe ?? 10;
        const priorEffort = totalReps(set.reps, priorRpe);
        const priorPercentage = rtsPercentage(priorEffort);
        return {
          ...set,
          priorRpe,
          // Compare the same effective-rep quantity used by the RTS conversion.
          // This ranks sets by how close their estimated effort is to the target.
          similarity: Math.abs(priorEffort - targetEffort),
          equivalentWeight: set.weight * targetPercentage / priorPercentage,
        };
      })
      .sort((a, b) => a.similarity - b.similarity || b.performedAt.localeCompare(a.performedAt))
      .slice(0, 5);
  }, [exerciseHistory, targetRepsNumber, targetRpeNumber, validTarget, workoutExercise.workoutId]);

  const suggestedWeight = useMemo(() => {
    if (suggestions.length === 0) return undefined;
    const weights = suggestions.map((set) => set.equivalentWeight).sort((a, b) => a - b);
    const middle = Math.floor(weights.length / 2);
    const median = weights.length % 2 === 0 ? (weights[middle - 1] + weights[middle]) / 2 : weights[middle];
    return Math.round(median / 2.5) * 2.5;
  }, [suggestions]);

  function quickAdd() {
    const w = weight.trim() === '' ? last?.weight ?? 45 : Number(weight);
    const r = reps.trim() === '' ? last?.reps ?? 8 : Number(reps);

    if (!Number.isFinite(w) || w < 0 || !Number.isInteger(r) || r <= 0) {
      setError('Enter a valid weight and reps');
      return;
    }
    // An empty RPE field is sent as null, which the backend reads as the
    // configured default (10) rather than as zero.
    let parsedRPE: number | null = null;
    if (showRPE && rpe.trim() !== '') {
      const parsed = Number(rpe);
      if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) {
        setError('RPE must be between 0 and 10');
        return;
      }
      parsedRPE = parsed;
    }

    setError(undefined);
    onLogSet(workoutExercise.id, { weight: w, reps: r, isWarmup, rpe: parsedRPE, notes: notes.trim() || undefined });
  }

  const volume = working.reduce((sum, s) => sum + s.weight * s.reps, 0);
  // Must use the same formula as the backend, or this summary would disagree
  // with the chart and the PR badge for the very same sets.
  const topEst = working.reduce(
    (best, s) => Math.max(best, estimated1RM(s.weight, s.reps, formula, s.rpe)),
    0,
  );

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/60">
      <header className="flex items-start justify-between gap-3 px-3 py-2.5">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-100">
            {workoutExercise.exercise.name}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            {working.length} working set{working.length === 1 ? '' : 's'}
            {workoutExercise.sets.length > working.length &&
              ` · ${workoutExercise.sets.length - working.length} warmup`}
            {volume > 0 && ` · ${formatVolume(volume)} lb`}
            {topEst > 0 && ` · e1RM ${formatWeight(topEst)}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {workoutExercise.exercise.muscleGroup && (
            <Badge>{workoutExercise.exercise.muscleGroup}</Badge>
          )}
          <button
            type="button"
            onClick={() => onRemove(workoutExercise.id)}
            className="rounded-md px-1.5 py-1 text-xs text-slate-600 transition-colors hover:bg-red-950/50 hover:text-red-400"
            aria-label={`Remove ${workoutExercise.exercise.name}`}
          >
            Remove
          </button>
        </div>
      </header>

      <div className="border-t border-slate-800/70 px-3 py-2">
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={suggestionOpen}
          onClick={() => setSuggestionOpen((open) => !open)}
        >
          {suggestionOpen ? 'Hide weight suggestions' : 'Suggest a weight from past sets'}
        </Button>
        {suggestionOpen && (
          <div className="mt-2 flex flex-col gap-3 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
            <p className="text-xs text-slate-400">Choose your target reps and RPE to compare past working sets.</p>
            <div className="grid grid-cols-2 gap-2 sm:max-w-xs">
              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Target reps
                <input
                  aria-label={`${workoutExercise.exercise.name} target reps`}
                  type="number"
                  min={1}
                  max={30}
                  step={1}
                  value={targetReps}
                  onChange={(event) => setTargetReps(event.target.value)}
            className="min-h-11 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-base tabular-nums text-slate-100 sm:text-sm"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs text-slate-400">
                Target RPE
                <input
                  aria-label={`${workoutExercise.exercise.name} target RPE`}
                  type="number"
                  min={1}
                  max={10}
                  step={0.5}
                  value={targetRpe}
                  onChange={(event) => setTargetRpe(event.target.value)}
                  className="min-h-11 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-base tabular-nums text-slate-100 sm:text-sm"
                />
              </label>
            </div>
            {!validTarget ? (
              <p className="text-xs text-slate-500">Enter 1–30 reps and an RPE from 1–10.</p>
            ) : loadingHistory ? (
              <p className="text-xs text-slate-500">Loading past sets…</p>
            ) : historyError ? (
              <p role="alert" className="text-xs text-red-400">Couldn’t load past sets.</p>
            ) : suggestions.length === 0 ? (
              <p className="text-xs text-slate-500">No past working sets yet. Log this exercise and suggestions will appear next time.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm text-slate-200">
                    Suggested: <strong className="text-emerald-400">{formatWeight(suggestedWeight ?? 0)} lb</strong>
                    <span className="ml-1 text-xs text-slate-500">for {targetRepsNumber} reps @ {targetRpeNumber} RPE</span>
                  </p>
                  <Button size="sm" variant="secondary" onClick={() => {
                    if (suggestedWeight === undefined) return;
                    setWeight(String(suggestedWeight));
                    setReps(String(targetRepsNumber));
                    if (showRPE) setRpe(String(targetRpeNumber));
                  }}>
                    Use {formatWeight(suggestedWeight ?? 0)} lb
                  </Button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Estimate converts past sets with the RTS reps/RPE chart, then rounds to the nearest 2.5 lb. Sets without recorded RPE count as RPE 10.
                </p>
                <div className="flex flex-col divide-y divide-slate-800/70">
                  <p className="pb-1 text-xs font-medium uppercase tracking-wide text-slate-500">Similar past sets</p>
                  {suggestions.map((set) => (
                    <div key={`${set.workoutId}-${set.weight}-${set.reps}-${set.rpe ?? 'none'}-${set.performedAt}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                      <span className="text-slate-300">{formatWeight(set.weight)} lb × {set.reps} @ {set.rpe === undefined ? 'RPE —' : `RPE ${formatRPE(set.rpe)}`}</span>
                      <span className="truncate text-slate-500">{formatDate(set.performedAt)} · {set.workoutName}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {workoutExercise.notes && (
        <p className="whitespace-pre-wrap border-t border-slate-800/70 px-3 py-2 text-xs text-sky-200/80">
          {workoutExercise.notes}
        </p>
      )}

      <div
        className={[
          'grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 border-y border-slate-800/70 px-3 py-1.5',
          showRPE
            ? 'sm:grid-cols-[1.5rem_1fr_1fr_3.5rem_auto]'
            : 'sm:grid-cols-[1.5rem_1fr_1fr_auto]',
        ].join(' ')}
      >
        <span />
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Weight</span>
        <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Reps</span>
        {showRPE && (
          <span
            className="hidden text-xs font-medium uppercase tracking-wide text-slate-500 sm:inline"
            title="Rate of perceived exertion, 1-10"
          >
            RPE
          </span>
        )}
        <span />
      </div>

      {workoutExercise.sets.map((s, i) => (
        <SetRow
          key={s.id}
          set={s}
          index={i}
          saving={savingSetId === s.id}
          onSave={(id, patch) => onUpdateSet(workoutExercise.id, id, patch)}
          onDelete={(id) => onDeleteSet(workoutExercise.id, id)}
        />
      ))}

      <div className="flex flex-col gap-2 border-t border-slate-800/70 p-3">
        <ErrorBanner message={error} onDismiss={() => setError(undefined)} />
        <div className={['grid gap-2', showRPE ? 'grid-cols-[1fr_1fr_3.5rem]' : 'grid-cols-2'].join(' ')}>
          <input
            aria-label="New set weight"
            inputMode="decimal"
            placeholder={last ? formatWeight(last.weight) : 'Weight'}
            className="min-h-11 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-base tabular-nums text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none sm:text-sm"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
          <input
            aria-label="New set reps"
            inputMode="numeric"
            placeholder={last ? String(last.reps) : 'Reps'}
            className="min-h-11 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-base tabular-nums text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none sm:text-sm"
            value={reps}
            onChange={(e) => setReps(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') quickAdd();
            }}
          />
          {showRPE && (
            <input
              aria-label="New set RPE"
              inputMode="decimal"
              placeholder="RPE"
              title="1-10. Leave blank to assume a max effort."
              className="min-h-11 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-base tabular-nums text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none sm:text-sm"
              value={rpe}
              onChange={(e) => setRpe(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') quickAdd();
              }}
            />
          )}
        </div>
        <input
          aria-label="New set notes"
          placeholder="Notes (optional)"
          className="min-h-11 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-base text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none sm:text-sm"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <div className="flex items-center gap-2">
          <Button size="sm" className="min-h-10" onClick={quickAdd} disabled={logging}>
            {logging ? 'Logging…' : 'Add set'}
          </Button>
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-400">
            <input
              type="checkbox"
              checked={isWarmup}
              onChange={(e) => setIsWarmup(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-emerald-600"
            />
            Warmup
          </label>
        </div>
      </div>
    </section>
  );
}
