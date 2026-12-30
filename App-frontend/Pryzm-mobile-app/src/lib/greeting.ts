// [before the username, after it]. Same list as the website's dashboard.
const GREETINGS: [string, string][] = [
  ["Welcome back,", ""],
  ["Good to see you,", ""],
  ["Hey there,", ""],
  ["Trust your instincts,", ""],
  ["Let’s make some calls,", ""],
  ["Ready to call it,", "?"],
  ["What’s your next call,", "?"],
  ["Back for more,", "?"],
];

let last: [string, string] | null = null;

/** A random greeting, never the same one twice in a row. */
export function pickGreeting(): [string, string] {
  const choices = GREETINGS.filter((greeting) => greeting !== last);
  last = choices[Math.floor(Math.random() * choices.length)];
  return last;
}
