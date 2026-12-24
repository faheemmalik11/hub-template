import { z } from "zod";
import { dateInputProblem } from "../data/date-input.ts";

export const isoDateSchema = z
  .string()
  .refine((value) => value !== "" && dateInputProblem(value) === null, {
    message: "Not a real date within the supported years",
  });
