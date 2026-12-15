import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { type Gql, Id, text, WORKFLOW } from "./shared";

export function registerWorkflowsReadTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "extract_movements",
    {
      title: "Extract movements from text",
      description:
        "Uses AI to extract structured movements (name, date, amount) from pasted bank statement " +
        "text or HTML. Read-only: nothing is written; use `create_movement` for each extracted line.",
      inputSchema: z.object({ text: z.string().min(1).describe("Bank statement text or HTML.") }),
      annotations: { readOnlyHint: true },
    },
    async ({ text: input }) => {
      const { extractMovements } = await gql<{ extractMovements: unknown }>(
        `mutation Extract($text: String!) {
          extractMovements(text: $text) { dropped movements { name date amount } }
        }`,
        { text: input },
      );
      return text(extractMovements);
    },
  );
}

export function registerWorkflowsWriteTools(server: McpServer, gql: Gql) {
  server.registerTool(
    "trigger_workflow",
    {
      title: "Run the reconciliation workflow on a movement",
      description:
        "Runs (or re-runs) the AI workflow that reconciles a movement: it creates or links " +
        "activities until the movement is fully allocated. An optional message guides the run.",
      inputSchema: z.object({
        movementId: Id,
        message: z
          .string()
          .optional()
          .describe("Initial guidance for the workflow, e.g. what the movement is."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async ({ movementId, message }) => {
      const { triggerWorkflow } = await gql<{ triggerWorkflow: unknown }>(
        `mutation Trigger($movementId: String!, $message: String) {
          triggerWorkflow(movementId: $movementId, message: $message) { ${WORKFLOW} }
        }`,
        { movementId, message },
      );
      return text(triggerWorkflow);
    },
  );

  server.registerTool(
    "answer_workflow",
    {
      title: "Answer a workflow question",
      description:
        "Answers the pending question of a workflow in 'awaiting_answer' status (pick an optionId " +
        "or write free-form content) and resumes the run. On a reconciled movement's workflow, " +
        "the answer is treated as a follow-up question.",
      inputSchema: z.object({
        id: Id.describe("Workflow ID."),
        content: z.string().min(1).describe("Free-form answer text."),
        optionId: z.string().optional().describe("ID of a presented option to pick instead."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    async (args) => {
      const { answerWorkflow } = await gql<{ answerWorkflow: unknown }>(
        `mutation Answer($id: String!, $content: String!, $optionId: String) {
          answerWorkflow(id: $id, content: $content, optionId: $optionId) { ${WORKFLOW} }
        }`,
        args,
      );
      return text(answerWorkflow);
    },
  );
}
