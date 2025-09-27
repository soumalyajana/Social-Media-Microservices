const amqp = require("amqplib");
const logger = require("./logger");

let connection = null;
let channel = null;

const EXCHANGE_NAME = "facebook_events";

async function connectToRabbitMQ() {
  try {
    connection = await amqp.connect(process.env.RABBITMQ_URL);

    // Handle unexpected errors
    connection.on("error", (err) => {
      logger.error("RabbitMQ connection error:", err.message);
    });

    // Handle connection close
    connection.on("close", () => {
      logger.warn("RabbitMQ connection closed. Reconnecting...");
      connection = null;
      channel = null;
      setTimeout(connectToRabbitMQ, 5000); // try reconnect after 5s
    });

    channel = await connection.createChannel();
    await channel.assertExchange(EXCHANGE_NAME, "topic", { durable: false });

    logger.info("Connected to RabbitMQ");
    return channel;
  } catch (e) {
    logger.error("Error connecting to RabbitMQ:", e.message);
    setTimeout(connectToRabbitMQ, 5000); // retry after 5s
  }
}

async function publishEvent(routingKey, message) {
  try {
    if (!channel) {
      await connectToRabbitMQ();
    }

    channel.publish(
      EXCHANGE_NAME,
      routingKey,
      Buffer.from(JSON.stringify(message))
    );

    logger.info(`Event published: ${routingKey}`, { service: "post-service" });
  } catch (err) {
    logger.error("Failed to publish event:", err.message);
  }
}

module.exports = { connectToRabbitMQ, publishEvent };
