import type { ReactElement } from "react";

import { TOUR_STEPS } from "../lib/tour";
import { TAB_LABEL, type Tab } from "../lib/tabs";
import {
  AddIcon,
  PlanogramIcon,
  ProgressIcon,
  ReportIcon,
  SettingsIcon,
  StockIcon,
  TeamIcon,
  TodayIcon,
} from "./icons";

type Icon = (props: { size?: number }) => ReactElement;

const ICONS: Record<Tab, Icon> = {
  today: TodayIcon,
  stock: StockIcon,
  planogram: PlanogramIcon,
  add: AddIcon,
  report: ReportIcon,
  progress: ProgressIcon,
  team: TeamIcon,
  settings: SettingsIcon,
};

type Props = {
  step: number;
  onNext: () => void;
  onSkip: () => void;
};

/** The five-step tour: one line, a small picture of the tab, and a Next button. */
export function TourCard({ step, onNext, onSkip }: Props) {
  const at = Math.min(Math.max(step, 0), TOUR_STEPS.length - 1);
  const current = TOUR_STEPS[at] ?? TOUR_STEPS[0];
  if (!current) return null;
  const last = at === TOUR_STEPS.length - 1;
  const Icon = ICONS[current.tab];

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label="Tour">
      <p className="tour__count">
        Step {at + 1} of {TOUR_STEPS.length}
      </p>

      <div className="tour__pic" aria-hidden="true">
        <div className="tour__frame">
          <span className="tour__chip is-on">
            <Icon size={20} />
            {TAB_LABEL[current.tab]}
          </span>
          <span className="tour__line-1" />
          <span className="tour__line-2" />
        </div>
      </div>

      <p className="tour__line">{current.line}</p>

      <div className="tour__actions">
        <button type="button" className="btn btn--primary" onClick={onNext}>
          {last ? "Done" : "Next"}
        </button>
        <button type="button" className="link" onClick={onSkip}>
          Skip tour
        </button>
      </div>
    </div>
  );
}
