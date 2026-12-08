import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compile, evaluate, initialState, toMarkdown } from "./core";
import { isAction, isNode, list, nodes } from "./logic/values";

function open(source: string) {
  const { diagnostics, program } = compile(source);
  expect(diagnostics).toEqual([]);
  if (!program) throw new Error("Spec did not compile");
  const state = initialState(program);
  const render = () => evaluate(program, state).roots;
  return { render, state };
}

describe("reply table extensions", () => {
  it("retains legacy row shapes and settings and adds details at the matching index", () => {
    const { render } = open(`Table(["Name"], [["First"], {Name: "Second"}, "Third"], true, rowDetails: [null, Text("Details")])
Row([Button("Legacy")])
Row([Button("New"), Other()], justify: "space-between")`);
    const [table, legacy, distributed] = render();
    expect(table.props).toMatchObject({
      rows: [["First"], { Name: "Second" }, "Third"],
      comments: true,
      rowDetails: [null, { type: "Text" }],
    });
    expect(toMarkdown([table])).toContain("| Details |\n| Third |");
    expect(legacy.props).not.toHaveProperty("justify");
    expect(distributed.props.justify).toBe("space-between");
    expect(nodes(legacy.props.children)[0].props).toEqual({ label: "Legacy" });
    expect(compile('Row([], justify: "invalid")').program).toBeNull();
  });

  it("requires accessible names and an icon for icon-only controls", () => {
    const { render } = open(`Checkbox(false, [], " ")
Button(" ", [], icon: "ellipsis", iconOnly: true)
Button("More", [], iconOnly: true)
Button("More", [], icon: "ellipsis", iconOnly: true, pressed: false)`);
    expect(render().map(({ type }) => type)).toEqual(["Error", "Error", "Error", "Button"]);
    expect(render()[3].props).toMatchObject({ label: "More", pressed: false, iconOnly: true });
  });

  it("replaces selected actions with text and sends only answered rows in original order", () => {
    const source = readFileSync(new URL("../gallery/Table-Replies.ui", import.meta.url), "utf8");
    const { render, state } = open(source);
    const card = () => nodes(render()[0].props.children);
    const control = (row: number, index: number) => {
      const cell = list(list(card()[0].props.rows)[row - 1])[1];
      if (!isNode(cell)) throw new Error("Expected response controls");
      return nodes(cell.props.children)[index];
    };
    const press = (row: number, index: number) => {
      for (const action of list(control(row, index).props.action)) {
        if (isAction(action) && action.type === "set") state[action.name] = action.value;
      }
    };
    const expectMessage = (message: string) => {
      const [, preview, submit] = card();
      expect(preview.props.code).toBe(message);
      expect(submit.props.action).toEqual([{ kind: "action", type: "send", text: message }]);
    };

    expectMessage("2 - do it\n3 - Use the same blue as the shed.\n4 - Approved");
    press(2, 1);
    expect(control(2, 0).props.checked).toBe(true);
    expect(list(card()[0].props.rowDetails)[1]).toMatchObject({ type: "TextArea" });
    state.draft = "Set it under the oak.\n  Leave room for the path. ";
    expect(control(2, 0).props.checked).toBe(false);
    expectMessage("2 - Set it under the oak. Leave room for the path.\n3 - Use the same blue as the shed.\n4 - Approved");
    state.draft = "";
    expect(control(2, 0).props.checked).toBe(false);
    press(4, 1);
    state.draft = "Use fewer lanterns.";
    expect(control(4, 0).props.pressed).toBe(false);
    expectMessage("3 - Use the same blue as the shed.\n4 - Use fewer lanterns.");
    press(4, 0);
    expectMessage("3 - Use the same blue as the shed.\n4 - Approved");
  });
});
