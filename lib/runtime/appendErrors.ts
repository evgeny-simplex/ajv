import type {ErrorObject} from "../types"

export default function appendErrors(errors: ErrorObject[], from: ErrorObject[]): ErrorObject[] {
  for (const err of from) errors.push(err)
  return errors
}

appendErrors.code =
  "function(errors,from){for(var i=0;i<from.length;i++)errors.push(from[i]);return errors}"
