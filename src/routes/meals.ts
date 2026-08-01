import type { FastifyInstance } from "fastify";
import { knex } from "../database";
import { checkSessionIdExists } from "../middlewares/check-sessiond-id-exists";
import { randomUUID } from "crypto";

import { z } from "zod";

export async function mealsRoutes(app: FastifyInstance) {
  app.get(
    "/",
    {
      preHandler: [checkSessionIdExists],
    },
    async (request, reply) => {
      const { sessionId } = request.cookies;

      const meals = await knex("meals").where("sessionId", sessionId).select();

      return {
        total: meals.length,
        items: meals,
      };
    },
  );

  app.get(
    "/:id",
    {
      preHandler: [checkSessionIdExists],
    },
    async (request, reply) => {
      const getMealParamsSchema = z.object({
        id: z.string().uuid(),
      });

      const { id } = getMealParamsSchema.parse(request.params);

      const { sessionId } = request.cookies;

      const meals = await knex("meals")
        .where({
          id,
          sessionId: sessionId!,
        })
        .first();

      return {
        ...meals,
      };
    },
  );

  app.post("/", async (request, reply) => {
    const createMealBodySchema = z.object({
      name: z.string(),
      description: z.string(),
      occuredAt: z.coerce.date(),
      isOnDiet: z.boolean(),
    });

    const { name, description, occuredAt, isOnDiet } =
      createMealBodySchema.parse(request.body);

    let sessionId = request.cookies.sessionId;

    if (!sessionId) {
      sessionId = randomUUID();

      reply.cookie("sessionId", sessionId, {
        path: "/",
        maxAge: 60 * 60 * 24, // 7 days
      });
    }

    await knex("meals").insert({
      id: randomUUID(),
      name,
      description,
      occuredAt,
      isOnDiet,
      sessionId,
    });

    return reply.status(201).send();
  });

  app.delete(
    "/:id",
    {
      preHandler: [checkSessionIdExists],
    },
    async (request, reply) => {
      const getMealParamsSchema = z.object({
        id: z.string().uuid(),
      });

      const { id } = getMealParamsSchema.parse(request.params);

      const { sessionId } = request.cookies;

      await knex("meals")
        .where({
          id,
          sessionId: sessionId!,
        })
        .delete();

      return reply.status(204).send();
    },
  );

  app.patch(
    "/:id",
    {
      preHandler: [checkSessionIdExists],
    },
    async (request, reply) => {
      const updateMealBodySchema = z
        .object({
          name: z.string(),
          description: z.string(),
          occuredAt: z.coerce.date(),
          isOnDiet: z.boolean(),
        })
        .partial();

      const getMealParamsSchema = z.object({
        id: z.string().uuid(),
      });

      const { name, description, occuredAt, isOnDiet } =
        updateMealBodySchema.parse(request.body);

      const { id } = getMealParamsSchema.parse(request.params);

      const { sessionId } = request.cookies;

      const updatedRows = await knex("meals")
        .where({
          id,
          sessionId: sessionId!,
        })
        .update({
          name,
          description,
          occuredAt,
          isOnDiet,
        });

      if (updatedRows === 0) {
        return reply.status(404).send({
          message: "Meal not found",
        });
      }

      return reply.status(204).send();
    },
  );

  app.get(
    "/metrics",
    {
      preHandler: [checkSessionIdExists],
    },
    async (request, reply) => {
      const { sessionId } = request.cookies;

      const meals = await knex("meals")
        .where({
          sessionId: sessionId!,
        })
        .select("isOnDiet");

      const totalMeals = meals.length;

      const totalMealsOnDiet = meals.filter((meal) => meal.isOnDiet).length;

      const totalMealsOffDiet = meals.filter((meal) => !meal.isOnDiet).length;

      let bestSequence = 0;
      let currentSequence = 0;

      for (const meal of meals) {
        if (meal.isOnDiet) {
          currentSequence++;

          if (currentSequence > bestSequence) {
            bestSequence = currentSequence;
          }
        } else {
          currentSequence = 0;
        }
      }

      return reply.status(200).send({
        totalMeals,
        totalMealsOnDiet,
        totalMealsOffDiet,
        bestSequence,
      });
    },
  );
}
