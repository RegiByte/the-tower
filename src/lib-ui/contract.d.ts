/**
 * What a `tower-*` element promises, each name with what it means: the attributes a render writes, the properties and
 * events code uses, and the custom states (`:state(<name>)`) a stylesheet reads. Never its `ui-*` parts.
 */
export type ElementContract = {
  attributes: Record<string, string>
  properties: Record<string, string>
  events: Record<string, string>
  states: Record<string, string>
}
