/**
 * Points and the daily streak are said the same way everywhere (Home, the
 * lesson list, a finished lesson, the daily result): "120 points",
 * "4 days in a row".
 */
export const daysInARow = (streak: number): string => `${streak} ${daysWord(streak)}`;

/** The words after the number, for a total set as <b>4</b> days in a row. */
export const daysWord = (streak: number): string =>
  streak === 1 ? "day in a row" : "days in a row";

type ScoreProps = {
  points: number;
  streak: number;
  /** Points earned in the chosen course. */
  course: { name: string; points: number };
};

// Not a live region: the points gained are already part of each result, and
// repeating the totals after every answer would only add noise. Shown on the
// lesson list, never next to a question.
// Until points come from a second course, the course's points are the total:
// one points line, not the same number twice. Screen readers get the line as
// one sentence: read piece by piece, the bold numbers and words were each a
// stop of their own ("20", "English", "points", ","…). On screen the totals
// sit apart.
export const Score = ({ points, streak, course }: ScoreProps) => {
  const one = course.points === points;
  const said = [
    one ? `${points} points` : `${course.points} ${course.name} points`,
    one ? undefined : `${points} points in all`,
    daysInARow(streak),
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <p className="score">
      <span className="sr-only">{`${said}.`}</span>
      {one ? (
        <span aria-hidden="true">
          <b>{points}</b> points
        </span>
      ) : (
        <>
          <span aria-hidden="true">
            <b>{course.points}</b> {course.name} points
          </span>
          <span aria-hidden="true">
            <b>{points}</b> points in all
          </span>
        </>
      )}
      <span aria-hidden="true">
        <b>{streak}</b> {daysWord(streak)}
      </span>
    </p>
  );
};
