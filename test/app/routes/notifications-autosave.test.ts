import { describe, expect, it, jest } from "@jest/globals";
import { AutosaveQueue } from "~/routes/notifications._components/notification-autosave";

type State = { a: boolean; b: boolean; lead: number };
const equals = (x: State, y: State) => x.a === y.a && x.b === y.b && x.lead === y.lead;
const initial: State = { a: false, b: false, lead: 24 };

function setup() {
  const sent: State[] = [];
  const saved: State[] = [];
  const queue = new AutosaveQueue<State>({
    initial,
    send: (value) => sent.push(value),
    equals,
    onSaved: (value) => saved.push(value),
  });
  return { queue, sent, saved };
}

describe("notification autosave queue", () => {
  it("shows a change at once and sends it", () => {
    const { queue, sent } = setup();

    queue.change({ ...initial, a: true });

    expect(queue.getSnapshot()).toMatchObject({
      value: { ...initial, a: true },
      saving: true,
      saved: false,
      failed: false,
    });
    expect(sent).toEqual([{ ...initial, a: true }]);
  });

  it("marks the save done and reports it once", () => {
    const { queue, sent, saved } = setup();
    queue.change({ ...initial, a: true });

    queue.settle(true);

    expect(queue.getSnapshot()).toMatchObject({ value: { ...initial, a: true }, saving: false, saved: true });
    expect(saved).toEqual([{ ...initial, a: true }]);
    expect(sent).toHaveLength(1);
  });

  it("holds quick changes until the running request is answered, then sends only the latest state", () => {
    const { queue, sent, saved } = setup();

    queue.change({ ...initial, a: true });
    queue.change({ ...initial, a: true, b: true });
    queue.change({ ...initial, a: true, b: true, lead: 12 });
    // Nothing overlaps the request in flight.
    expect(sent).toEqual([{ ...initial, a: true }]);
    expect(queue.getSnapshot().value).toEqual({ a: true, b: true, lead: 12 });

    queue.settle(true);
    expect(sent).toEqual([
      { ...initial, a: true },
      { a: true, b: true, lead: 12 },
    ]);
    expect(queue.getSnapshot()).toMatchObject({ saving: true, saved: false });

    queue.settle(true);
    expect(saved).toEqual([
      { ...initial, a: true },
      { a: true, b: true, lead: 12 },
    ]);
    expect(queue.getSnapshot()).toMatchObject({ value: { a: true, b: true, lead: 12 }, saving: false, saved: true });
  });

  it("ends on the last state the user chose, even when a switch is turned back to the stored value in flight", () => {
    const { queue, sent } = setup();

    queue.change({ ...initial, a: true });
    queue.change(initial);
    queue.settle(true);

    // The server holds { a: true }, so the screen's own state has to be sent again.
    expect(sent).toEqual([{ ...initial, a: true }, initial]);
    queue.settle(true);
    expect(queue.getSnapshot().value).toEqual(initial);
  });

  it("sends nothing when the user changes a value and changes it back before anything was sent", () => {
    const { queue, sent } = setup();

    queue.change(initial);

    expect(sent).toEqual([]);
    expect(queue.getSnapshot().saving).toBe(false);
  });

  it("returns to the last saved state when a request fails", () => {
    const { queue, sent, saved } = setup();
    queue.change({ ...initial, a: true });
    queue.settle(true);
    queue.change({ ...initial, a: true, b: true });
    queue.change({ ...initial, a: true, b: true, lead: 6 });

    queue.settle(false);

    expect(queue.getSnapshot()).toMatchObject({
      value: { ...initial, a: true },
      saving: false,
      saved: false,
      failed: true,
    });
    expect(sent).toHaveLength(2);
    expect(saved).toEqual([{ ...initial, a: true }]);
  });

  it("retries the state that failed", () => {
    const { queue, sent } = setup();
    queue.change({ ...initial, b: true });
    queue.settle(false);

    queue.retry();

    expect(queue.getSnapshot()).toMatchObject({ value: { ...initial, b: true }, saving: true, failed: false });
    expect(sent).toEqual([
      { ...initial, b: true },
      { ...initial, b: true },
    ]);
  });

  it("retries the latest state the user chose, including changes made while the failed request ran", () => {
    const { queue, sent } = setup();
    queue.change({ ...initial, a: true });
    queue.change({ ...initial, a: true, b: true });
    queue.settle(false);
    expect(queue.getSnapshot()).toMatchObject({ value: initial, failed: true, retryable: true });

    queue.retry();

    expect(sent).toEqual([
      { ...initial, a: true },
      { ...initial, a: true, b: true },
    ]);
    queue.settle(true);
    expect(queue.getSnapshot()).toMatchObject({ value: { ...initial, a: true, b: true }, saved: true, failed: false });
  });

  it("sends the saved state once more when the user went back to it and the lost answer may have stored the failed one", () => {
    const { queue, sent } = setup();
    queue.change({ ...initial, a: true });
    queue.change(initial);

    queue.settle(false);

    // The user's last choice is the saved state, so the screen shows no failure while that state is sent again in order.
    expect(sent).toEqual([{ ...initial, a: true }, initial]);
    expect(queue.getSnapshot()).toMatchObject({ value: initial, saving: true, failed: false });
    queue.settle(true);
    expect(queue.getSnapshot()).toMatchObject({ value: initial, saving: false, failed: false, saved: true });
    // That second send is not a change the user made, so it is not counted as a save.
    expect(sent).toHaveLength(2);
  });

  it("reports a failure whose retry sends the saved state when sending it again fails too", () => {
    const { queue, sent } = setup();
    queue.change({ ...initial, a: true });
    queue.change(initial);
    queue.settle(false);

    queue.settle(false);

    expect(queue.getSnapshot()).toMatchObject({ value: initial, saving: false, failed: true, retryable: true });
    queue.retry();
    expect(sent).toEqual([{ ...initial, a: true }, initial, initial]);
  });

  it("shows a failure without a retry when the server refused the save", () => {
    const { queue, sent } = setup();
    queue.change({ ...initial, a: true });
    queue.change({ ...initial, a: true, b: true });

    queue.settle(false, { retry: false });

    expect(queue.getSnapshot()).toMatchObject({ value: initial, saving: false, failed: true, retryable: false });
    queue.retry();
    expect(sent).toHaveLength(1);
    expect(queue.getSnapshot().saving).toBe(false);
  });

  it("forgets the failure when the user chooses something else", () => {
    const { queue } = setup();
    queue.change({ ...initial, b: true });
    queue.settle(false);

    queue.change({ ...initial, a: true });

    expect(queue.getSnapshot().failed).toBe(false);
    queue.settle(false);
    queue.retry();
    expect(queue.getSnapshot().value).toEqual({ ...initial, a: true });
  });

  it("ignores an answer when no request is running", () => {
    const { queue, saved } = setup();

    queue.settle(true);

    expect(saved).toEqual([]);
    expect(queue.getSnapshot()).toMatchObject({ saving: false, saved: false, failed: false });
  });

  it("takes a new state from the server only while nothing of the user's own is pending", () => {
    const { queue } = setup();
    const server: State = { a: true, b: true, lead: 24 };

    queue.adopt(server);
    expect(queue.getSnapshot().value).toEqual(server);

    queue.change({ ...server, lead: 3 });
    queue.adopt(initial);
    expect(queue.getSnapshot().value).toEqual({ ...server, lead: 3 });
  });

  it("notifies subscribers on every change of the snapshot", () => {
    const { queue } = setup();
    const listener = jest.fn();
    const unsubscribe = queue.subscribe(listener);

    queue.change({ ...initial, a: true });
    queue.settle(true);
    unsubscribe();
    queue.change(initial);

    expect(listener).toHaveBeenCalledTimes(2);
  });
});
