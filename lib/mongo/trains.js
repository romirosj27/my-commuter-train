import clientPromise from ".";

let client;
let db;
let trains;

async function init() {
    if (db) return; // If the database is already initialized, return early
    try {
        client = await clientPromise; // Initialize the MongoDB client
        db = await client.db('data'); // Connect to the database
        trains = await db.collection('trains'); // Get the trains collection
    } catch (error) {
        throw new Error('Failed to establish connection to database');
    }
}

export async function getTrains() {
    try {
        // Initialize the database connection if it's not already initialized
        if (!trains) await init();

        // Fetch the train data from the 'trains' collection
        const result = await trains
            .find({})
            // .limit(20) // Limit the results to 20 entries
            .toArray();

        // Map the result to include '_id' as a string
        const trainsData = result.map(train => ({
            ...train,
            _id: train._id.toString(), // Convert the MongoDB ObjectId to a string
        }));

        return { trains: trainsData }; // Return the formatted result
    } catch (error) {
        return { error };
    }
}

export async function addTrain(newTrain) {
    try {
        if (!trains) await init();

        const result = await trains.insertOne(newTrain);

        return { train: result.ops ? result.ops[0] : newTrain };
    } catch (error) {
        return { error: 'Failed to add train data!' };
    }
}
