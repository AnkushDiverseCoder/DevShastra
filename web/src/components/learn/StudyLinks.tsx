import { CalendarDays, Gauge, RotateCcw, Timer } from "lucide-react";
import Link from "next/link";

/** Links to the study tools that are not tied to one track. */
export function StudyLinks() {
  return (
    <nav aria-label="Study tools" className="study-links">
      <Link href="/learn/plan" className="btn-secondary btn-sm">
        <CalendarDays size={15} aria-hidden /> Study plan
      </Link>
      <Link href="/learn/revision" className="btn-secondary btn-sm">
        <RotateCcw size={15} aria-hidden /> Revision
      </Link>
      <Link href="/learn/mocks" className="btn-secondary btn-sm">
        <Timer size={15} aria-hidden /> Mock tests
      </Link>
      <Link href="/learn/speed" className="btn-secondary btn-sm">
        <Gauge size={15} aria-hidden /> Speed drill
      </Link>
    </nav>
  );
}
