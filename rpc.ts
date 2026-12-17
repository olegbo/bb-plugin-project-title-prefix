import { z } from "zod";

export const projectIdSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);

export const iconContract = {
  icons: {
    input: z.object({ keys: z.array(projectIdSchema) }),
    output: z.record(projectIdSchema, z.string().regex(/^[a-f0-9]{64}$/).nullable()),
  },
};
