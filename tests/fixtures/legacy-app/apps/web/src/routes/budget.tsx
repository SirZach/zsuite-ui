import { Button } from "@/components/ui/button";

export function Budget() {
  return (
    <section className="bg-[#0654ba] p-4">
      <svg viewBox="0 0 10 10" aria-hidden="true">
        <path d="M0 10L10 0" stroke="#22c55e" />
      </svg>
      <Button type="button">Assign</Button>
    </section>
  );
}
