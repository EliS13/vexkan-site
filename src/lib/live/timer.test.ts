import { expect, it } from "vitest";
import { timerAt } from "./timer";

it("runs like the slide: countdown, two minutes, a green switch window, buzzer", () => {
  const at = (s: number) => timerAt(s * 1000);
  expect(at(0)).toEqual({ phase: "countdown", text: "3" });
  expect(at(2.9)).toEqual({ phase: "countdown", text: "1" });
  expect(at(3)).toEqual({ phase: "running", text: "2:00" });
  expect(at(57.9)).toEqual({ phase: "running", text: "1:06" });
  expect(at(58)).toEqual({ phase: "switch", text: "1:05" });
  expect(at(67.9)).toEqual({ phase: "switch", text: "0:56" });
  expect(at(68)).toEqual({ phase: "running", text: "0:55" });
  expect(at(122.5)).toEqual({ phase: "running", text: "0:01" });
  expect(at(123)).toEqual({ phase: "done", text: "0:00" });
  expect(at(999)).toEqual({ phase: "done", text: "0:00" });
});
