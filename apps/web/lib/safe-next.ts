export function safeNext(value: unknown) {
  return typeof value === "string" && value.length <= 512 &&
    /^\/(?:[a-zA-Z0-9][a-zA-Z0-9/\-?=&_%]*)?$/.test(value) ? value : "/discover";
}
