const { DynamoDBClient } = require("@aws-sdk/client-dynamodb");
const { DynamoDBDocumentClient, PutCommand, QueryCommand, GetCommand } = require("@aws-sdk/lib-dynamodb");
const { randomUUID } = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);

const USERS_TABLE_NAME = process.env.USERS_TABLE_NAME;
const JWT_SECRET = process.env.JWT_SECRET;

// --- Helper Function ---
const createResponse = (statusCode, body) => ({
    statusCode,
    headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
    },
    body: JSON.stringify(body),
});

// --- Lambda Handlers ---

exports.signup = async (event) => {
    try {
        const { name, email, password } = JSON.parse(event.body);

        if (!name || !email || !password) {
            return createResponse(400, { message: 'Name, email, and password are required.' });
        }

        // --- PASSWORD VALIDATION REMOVED FOR DEMO ---

        const queryParams = new QueryCommand({
            TableName: USERS_TABLE_NAME,
            IndexName: 'email-index',
            KeyConditionExpression: 'email = :email',
            ExpressionAttributeValues: { ':email': email },
        });
        const { Items } = await docClient.send(queryParams);

        if (Items && Items.length > 0) {
            return createResponse(409, { message: 'User with this email already exists.' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const userId = randomUUID();

        const newUser = {
            userId,
            name,
            email,
            password: hashedPassword,
            createdAt: new Date().toISOString(),
        };

        const putParams = new PutCommand({
            TableName: USERS_TABLE_NAME,
            Item: newUser,
        });

        await docClient.send(putParams);
        
        return createResponse(201, { message: 'User created successfully.', userId });

    } catch (error) {
        console.error("Signup Error:", error);
        return createResponse(500, { message: 'An internal server error occurred.' });
    }
};

exports.login = async (event) => {
    try {
        const { email, password } = JSON.parse(event.body);
        if (!email || !password) {
            return createResponse(400, { message: 'Email and password are required.' });
        }

        const queryParams = new QueryCommand({
            TableName: USERS_TABLE_NAME,
            IndexName: 'email-index',
            KeyConditionExpression: 'email = :email',
            ExpressionAttributeValues: { ':email': email },
        });
        const { Items } = await docClient.send(queryParams);

        if (!Items || Items.length === 0) {
            return createResponse(401, { message: 'Invalid credentials.' });
        }

        const user = Items[0];
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return createResponse(401, { message: 'Invalid credentials.' });
        }

        const token = jwt.sign({ userId: user.userId, email: user.email }, JWT_SECRET, { expiresIn: '24h' });

        return createResponse(200, { token });

    } catch (error) {
        console.error("Login Error:", error);
        return createResponse(500, { message: 'An internal server error occurred.' });
    }
};

exports.authorize = async (event) => {
    const token = event.headers.authorization?.split(' ')[1];
    if (!token) {
        return { isAuthorized: false };
    }
    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        return {
            isAuthorized: true,
            context: {
                userId: decoded.userId,
            },
        };
    } catch (error) {
        console.error("Authorization Error:", error);
        return { isAuthorized: false };
    }
};

exports.getProfile = async (event) => {
    try {
        const userId = event.requestContext.authorizer.lambda.userId;

        const getUserParams = new GetCommand({
            TableName: USERS_TABLE_NAME,
            Key: { userId },
            ProjectionExpression: 'userId, #n, email',
            ExpressionAttributeNames: { '#n': 'name' }
        });
        const { Item: user } = await docClient.send(getUserParams);

        if (!user) {
            return createResponse(404, { message: 'User not found.' });
        }

        const getHabitsParams = new QueryCommand({
            TableName: process.env.HABITS_TABLE_NAME,
            KeyConditionExpression: 'userId = :userId',
            ExpressionAttributeValues: { ':userId': userId }
        });
        const { Items: habits } = await docClient.send(getHabitsParams);

        return createResponse(200, { user, habits: habits || [] });

    } catch (error) {
        console.error("Get Profile Error:", error);
        return createResponse(500, { message: 'An internal server error occurred.' });
    }
};

