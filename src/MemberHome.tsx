// The member's home screen: the club in four sections. Each section holds its own features, so new ones (golf or
// not) join a section instead of crowding one row of tabs (Leo, 2026-11-23).

export interface Section<PageName extends string> {
  id: string;
  label: string;
  description: string;
  pages: PageName[]; // the section's tabs; the first one opens when the section is picked
}

interface MemberHomeProps<PageName extends string> {
  name: string;
  sections: Section<PageName>[];
  onOpen: (section: Section<PageName>) => void;
}

export function MemberHome<PageName extends string>({ name, sections, onOpen }: MemberHomeProps<PageName>) {
  return (
    <section className="member-home" aria-labelledby="member-home-heading">
      <h2 id="member-home-heading">Welcome, {name.split(" ")[0]}</h2>
      <div className="section-cards">
        {sections.map((section) => (
          <button key={section.id} type="button" className="section-card" onClick={() => onOpen(section)}>
            <span className="section-card-title">{section.label}</span>
            <span className="section-card-description">{section.description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
