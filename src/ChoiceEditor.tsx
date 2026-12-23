import { MAX_CHOICES_PER_GROUP, MAX_OPTION_GROUPS, type OptionGroupDraft } from "./halfway";

// Halfway house staff set an item's choices: sets like "Cheese" (members pick one) or "Toppings" (members pick any),
// each choice with an optional extra charge (Leo, 2026-12-05: "staff should be able to add/change the items").

const emptyChoice = () => ({ name: "", extra: "" });

/** Edits an item's sets of choices. `itemName` labels the fields, so each is clear on its own. */
export function ChoiceEditor({
  itemName,
  value,
  onChange,
}: {
  itemName: string;
  value: OptionGroupDraft[];
  onChange: (draft: OptionGroupDraft[]) => void;
}) {
  const changeGroup = (index: number, changes: Partial<OptionGroupDraft>) =>
    onChange(value.map((group, at) => (at === index ? { ...group, ...changes } : group)));
  const changeChoice = (groupIndex: number, choiceIndex: number, changes: Partial<{ name: string; extra: string }>) =>
    changeGroup(groupIndex, {
      choices: value[groupIndex].choices.map((choice, at) => (at === choiceIndex ? { ...choice, ...changes } : choice)),
    });

  return (
    <div className="choice-editor">
      <p className="choice-editor-title">Choices</p>
      {value.length === 0 && (
        <p className="hint">None. Add a set of choices for things like cheese, toppings, flavors, or bread.</p>
      )}
      {value.map((group, groupIndex) => {
        const setName = group.name.trim() || `set ${groupIndex + 1}`;
        return (
          <fieldset key={groupIndex} className="choice-set">
            <legend className="visually-hidden">
              {itemName} choices, {setName}
            </legend>
            <label>
              Name of this set
              <input
                value={group.name}
                maxLength={30}
                placeholder="Like: Cheese"
                autoComplete="off"
                onChange={(event) => changeGroup(groupIndex, { name: event.target.value })}
              />
            </label>
            <div className="pick-kind" role="radiogroup" aria-label={`How members pick from ${setName}`}>
              <label>
                <input
                  type="radio"
                  name={`${itemName}-${groupIndex}-kind`}
                  checked={group.pickOne}
                  onChange={() => changeGroup(groupIndex, { pickOne: true })}
                />
                Pick one
              </label>
              <label>
                <input
                  type="radio"
                  name={`${itemName}-${groupIndex}-kind`}
                  checked={!group.pickOne}
                  onChange={() => changeGroup(groupIndex, { pickOne: false })}
                />
                Pick any
              </label>
            </div>
            <ul className="choice-rows">
              {group.choices.map((choice, choiceIndex) => (
                <li key={choiceIndex}>
                  <input
                    aria-label={`${setName} choice ${choiceIndex + 1}`}
                    value={choice.name}
                    maxLength={40}
                    placeholder="Like: Cheddar"
                    autoComplete="off"
                    onChange={(event) => changeChoice(groupIndex, choiceIndex, { name: event.target.value })}
                  />
                  <input
                    aria-label={`${setName} choice ${choiceIndex + 1} extra charge`}
                    className="choice-extra"
                    value={choice.extra}
                    inputMode="decimal"
                    placeholder="+ $0"
                    autoComplete="off"
                    onChange={(event) => changeChoice(groupIndex, choiceIndex, { extra: event.target.value })}
                  />
                  <button
                    type="button"
                    className="link-button danger"
                    aria-label={`Remove ${choice.name.trim() || `choice ${choiceIndex + 1}`} from ${setName}`}
                    onClick={() =>
                      changeGroup(groupIndex, { choices: group.choices.filter((_, at) => at !== choiceIndex) })
                    }
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <div className="choice-editor-actions">
              {group.choices.length < MAX_CHOICES_PER_GROUP && (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => changeGroup(groupIndex, { choices: [...group.choices, emptyChoice()] })}
                >
                  + Add a choice
                </button>
              )}
              <button
                type="button"
                className="link-button danger"
                onClick={() => onChange(value.filter((_, at) => at !== groupIndex))}
              >
                Remove {setName}
              </button>
            </div>
          </fieldset>
        );
      })}
      {value.length < MAX_OPTION_GROUPS && (
        <button
          type="button"
          className="link-button"
          onClick={() => onChange([...value, { name: "", pickOne: true, choices: [emptyChoice(), emptyChoice()] }])}
        >
          + Add a set of choices
        </button>
      )}
    </div>
  );
}
