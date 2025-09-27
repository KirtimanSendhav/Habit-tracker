const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, QueryCommand, PutCommand, DeleteCommand, UpdateCommand } = require("@aws-sdk/lib-dynamodb");
const { randomUUID } = require('crypto');

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const HABITS_TABLE_NAME = process.env.HABITS_TABLE_NAME;

// --- Helper Functions ---
const createResponse = (statusCode, body) => ({
    statusCode,
    headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
    },
    body: JSON.stringify(body),
});

// --- Lambda Handlers ---

exports.create = async (event) => {
    try {
        const userId = event.requestContext.authorizer.lambda.userId;
        const { title, description, frequency } = JSON.parse(event.body);

        if (!title || !frequency) {
            return createResponse(400, { message: 'Title and frequency are required.' });
        }

        const habitId = randomUUID();
        const newHabit = {
            userId,
            habitId,
            title,
            description: description || '',
            frequency,
            createdAt: new Date().toISOString(),
            completedDates: [],
            streak: 0,
        };

        const putParams = new PutCommand({
            TableName: HABITS_TABLE_NAME,
            Item: newHabit,
        });

        await docClient.send(putParams);

        return createResponse(201, newHabit);

    } catch (error) {
        console.error("Create Habit Error:", error);
        return createResponse(500, { message: 'An internal server error occurred.' });
    }
};

exports.list = async (event) => {
    try {
        const userId = event.requestContext.authorizer.lambda.userId;

        const queryParams = new QueryCommand({
            TableName: HABITS_TABLE_NAME,
            KeyConditionExpression: 'userId = :userId',
            ExpressionAttributeValues: { ':userId': userId },
        });

        const { Items } = await docClient.send(queryParams);

        return createResponse(200, Items || []);

    } catch (error) {
        console.error("List Habits Error:", error);
        return createResponse(500, { message: 'An internal server error occurred.' });
    }
};

exports.update = async (event) => {
    try {
        const userId = event.requestContext.authorizer.lambda.userId;
        const { habitId } = event.pathParameters;
        const { title, description, frequency } = JSON.parse(event.body);

        // For simplicity, we'll only allow updating these fields.
        // In a real app, you might have more complex update logic for streaks, etc.
        const updateParams = new UpdateCommand({
            TableName: HABITS_TABLE_NAME,
            Key: { userId, habitId },
            UpdateExpression: 'set title = :t, description = :d, frequency = :f',
            ExpressionAttributeValues: {
                ':t': title,
                ':d': description,
                ':f': frequency,
            },
            ReturnValues: 'ALL_NEW',
        });

        const { Attributes } = await docClient.send(updateParams);
        
        return createResponse(200, Attributes);

    } catch (error) {
        console.error("Update Habit Error:", error);
        return createResponse(500, { message: 'An internal server error occurred.' });
    }
};


exports.delete = async (event) => {
    try {
        const userId = event.requestContext.authorizer.lambda.userId;
        const { habitId } = event.pathParameters;

        const deleteParams = new DeleteCommand({
            TableName: HABITS_TABLE_NAME,
            Key: { userId, habitId },
        });

        await docClient.send(deleteParams);

        return createResponse(200, { message: 'Habit deleted successfully.' });

    } catch (error) {
        console.error("Delete Habit Error:", error);
        return createResponse(500, { message: 'An internal server error occurred.' });
    }
};

