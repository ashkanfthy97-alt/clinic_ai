import { ButtonLink } from "@/components/ui/button";
import { cx } from "@/lib/cx";

type Props = {
  alertText: string | null;
  link?: {
    href: string;
    label: string;
  };
  className?: string;
};

/**
 * Medical alert banner (DESIGN.md §7.1 rule): danger banner shown in the
 * patient profile header (all tabs) and doctor dashboard alerts card.
 * Receptionist sees plain alert text; doctor additionally sees "open chart" link.
 */
export function MedicalAlertBanner({
  alertText,
  link,
  className,
}: Props) {
  if (!alertText) return null;

  return (
    <div
      className={cx(
        "flex items-start gap-3 rounded-[12px] border border-danger/30 bg-danger-tint px-4 py-3 text-sm text-danger shadow-sm",
        className,
      )}
      role="status"
      aria-live="polite"
    >
      <svg
        aria-hidden
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        className="shrink-0 mt-0.5"
      >
        <path
          d="M8 1.5L15 14H1L8 1.5Z"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M8 6.5v3M8 11v.01"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-6">{alertText}</p>
        {link ? (
          <ButtonLink
            variant="ghost"
            size="sm"
            href={link.href}
            className="mt-2 text-danger hover:bg-danger/10"
          >
            <span className="latin">{link.label}</span>
          </ButtonLink>
        ) : null}
      </div>
    </div>
  );
}
