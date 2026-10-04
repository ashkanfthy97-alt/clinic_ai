type Props = {
  firstName: string;
  lastName: string;
  code: string;
  className?: string;
};

/** "Lucía F. · PAT-0001" formatting (DESIGN.md §2.4). */
export function PatientName({
  firstName,
  lastName,
  code,
  className,
}: Props) {
  const short = `${firstName} ${lastName.charAt(0)}.`;
  return (
    <span className={className}>
      <span className="text-ink font-medium">{short}</span>
      <span className="text-meta text-faint ms-1.5 latin">· {code}</span>
    </span>
  );
}
