import { beforeEach, describe, expect, it } from "vitest";

const persisted = new Map<string, string>();
globalThis.localStorage = {
  getItem: (key: string) => persisted.get(key) ?? null,
  setItem: (key: string, value: string) => void persisted.set(key, value),
  removeItem: (key: string) => void persisted.delete(key),
} as unknown as Storage;

const { useTemplates } = await import("./templates");
const { storage } = await import("../storage");

const template = (id: string, name: string, createdAt: string) => ({
  id,
  name,
  createdAt,
  updatedAt: createdAt,
  transactions: [],
});

type TestMutation = {
  mutationId: string;
  name:
    | "createTransactionTemplate"
    | "updateTransactionTemplate"
    | "deleteTransactionTemplate";
  mutation: Record<string, never>;
  variables: { id: string };
  rollbackData: unknown;
  events: { type: string; payload: unknown }[];
};

const mutation = (
  mutationId: string,
  name: TestMutation["name"],
  payload: { id: string; name?: string },
  rollbackData: unknown,
): TestMutation => ({
  mutationId,
  name,
  mutation: {},
  variables: { id: payload.id },
  rollbackData,
  events: [{ type: name, payload }],
});

const pending = (value: TestMutation) =>
  useTemplates.getState().handleMutationPending(value as never);
const succeed = (value: TestMutation) =>
  useTemplates.getState().handleMutationSuccess({
    ...value,
    result: {},
  } as never);
const fail = (value: TestMutation) =>
  useTemplates.getState().handleMutationError(value as never);

describe("transaction template pending mutation reconciliation", () => {
  beforeEach(() => {
    persisted.clear();
    useTemplates.setState({ templates: [], pendingMutations: [] });
  });

  it("preserves a pending create across fetches and clears it on success", () => {
    const server = template("server", "Server", "2026-01-01T00:00:00.000Z");
    const local = template("local", "Local", "2026-01-02T00:00:00.000Z");
    const create = mutation(
      "create-1",
      "createTransactionTemplate",
      local,
      undefined,
    );
    pending(create);
    useTemplates.getState().handleEvent({
      type: "createTransactionTemplate",
      payload: local,
    } as never);

    useTemplates.getState().setTemplates([server]);
    expect(useTemplates.getState().templates.map(({ id }) => id)).toEqual([
      "server",
      "local",
    ]);

    const persistedState = storage.getItem("transaction-templates-v2") as {
      state: { pendingMutations: Record<string, unknown>[] };
    };
    expect(persistedState.state.pendingMutations[0]).not.toHaveProperty(
      "mutation",
    );

    succeed(create);
    expect(useTemplates.getState().pendingMutations).toEqual([]);
    useTemplates.getState().setTemplates([server]);
    expect(useTemplates.getState().templates.map(({ id }) => id)).toEqual([
      "server",
    ]);
  });

  it("removes a failed create and clears its pending entry", () => {
    const local = template("local", "Local", "2026-01-02T00:00:00.000Z");
    const create = mutation(
      "create-1",
      "createTransactionTemplate",
      local,
      undefined,
    );
    pending(create);
    useTemplates.setState({ templates: [local] });

    fail(create);

    expect(useTemplates.getState().templates).toEqual([]);
    expect(useTemplates.getState().pendingMutations).toEqual([]);
  });

  it("replays a pending update over an older server snapshot and rolls it back", () => {
    const original = template("one", "Original", "2026-01-01T00:00:00.000Z");
    const update = mutation(
      "update-1",
      "updateTransactionTemplate",
      { id: original.id, name: "Optimistic" },
      original,
    );
    pending(update);
    useTemplates.setState({
      templates: [{ ...original, name: "Optimistic" }],
    });

    useTemplates.getState().setTemplates([original]);
    expect(useTemplates.getState().templates[0]?.name).toBe("Optimistic");

    fail(update);
    expect(useTemplates.getState().templates).toEqual([original]);
    expect(useTemplates.getState().pendingMutations).toEqual([]);
  });

  it("replays later pending updates after an earlier update fails", () => {
    const original = template("one", "Original", "2026-01-01T00:00:00.000Z");
    const first = mutation(
      "update-1",
      "updateTransactionTemplate",
      { id: original.id, name: "First" },
      original,
    );
    const second = mutation(
      "update-2",
      "updateTransactionTemplate",
      { id: original.id, name: "Second" },
      { ...original, name: "First" },
    );
    pending(first);
    pending(second);
    useTemplates.setState({
      templates: [{ ...original, name: "Second" }],
    });

    fail(first);
    expect(useTemplates.getState().templates[0]?.name).toBe("Second");
    expect(
      useTemplates
        .getState()
        .pendingMutations.map(({ mutationId }) => mutationId),
    ).toEqual(["update-2"]);

    fail(second);
    expect(useTemplates.getState().templates[0]?.name).toBe("First");
    expect(useTemplates.getState().pendingMutations).toEqual([]);
  });

  it("keeps pending deletes hidden and restores them in createdAt order on failure", () => {
    const older = template("older", "Older", "2026-01-01T00:00:00.000Z");
    const deleted = template("deleted", "Deleted", "2026-01-02T00:00:00.000Z");
    const newer = template("newer", "Newer", "2026-01-03T00:00:00.000Z");
    const remove = mutation(
      "delete-1",
      "deleteTransactionTemplate",
      { id: deleted.id },
      deleted,
    );
    pending(remove);
    useTemplates.setState({ templates: [older, newer] });

    useTemplates.getState().setTemplates([older, deleted, newer]);
    expect(useTemplates.getState().templates.map(({ id }) => id)).toEqual([
      "older",
      "newer",
    ]);

    fail(remove);
    expect(useTemplates.getState().templates.map(({ id }) => id)).toEqual([
      "older",
      "deleted",
      "newer",
    ]);
    expect(useTemplates.getState().pendingMutations).toEqual([]);
  });
});
