
const express = require('express')
const cors = require('cors')
const app = express()
require('dotenv').config()
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const stripe = require('stripe')(process.env.STRIPE_PAY);


const port = process.env.PORT || 3000

// tarcking id 
const crypto = require("crypto");

function generateTrackingId() {
    const prefix = "PRCL"; // your brand prefix
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, ""); // YYYYMMDD
    const random = crypto.randomBytes(3).toString("hex").toUpperCase(); // 6-char random hex

    return `${prefix}-${date}-${random}`;
}



// middleware
app.use(express.json());
app.use(cors());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@project-1.zd08b5r.mongodb.net/?appName=project-1`;

// Create a MongoClient with a MongoClientOptions object to set the Stable API version
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});



async function run() {
  try {
    // Connect the client to the server	(optional starting in v4.7)
    await client.connect();
    
    const db = client.db("zap-shift-db")
    const parcelCollection = db.collection("parcels")
    const paymentCollection = db.collection('payments')

    //parcel api get
    app.get('/parcels', async(req,res) => {
      const query = {}

    //  sender email deye niger data gulo pawer jonno
      const {email} = req.query;
      if(email) {
        query.senderEmail = email;

      }
      // letes product k age dekanur jonno short kora
       const options = { sort: {cratedAt: -1}}

      const cursor = parcelCollection.find(query, options);
      const result = await cursor.toArray();
      res.send(result)

    });

    // single parcel get
    app.get('/parcels/:id', async (req, res) => {
    const id = req.params.id;
    const query = { _id: new ObjectId(id)}
    const result = await parcelCollection.findOne(query);
    res.send(result)
    })
 
    //post api
    app.post('/parcels', async(req, res) => {
        const parcel = req.body;

        // parcel create a time 
        parcel.cratedAt = new Date();
        
        const result = await parcelCollection.insertOne(parcel);
        res.send(result)

    })

    //delete api
    app.delete('/parcels/:id' , async(req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id)}

      const result = await parcelCollection.deleteOne(query);
      res.send(result)
    })


    // new payment api 
    app.post('/payment-checkout-session', async(req, res) => {
      const paymentInfo = req.body;
      const amount = parseInt(paymentInfo.cost) * 100 ;
      const session = await stripe.checkout.sessions.create({

         line_items: [
      {
        
       price_data: {
        currency: 'usd',
        unit_amount:  amount,
        product_data: {
          name : ` please pay for : ${paymentInfo.parcelName}`
        },
       },
        quantity: 1,
      },
    ],
    mode: 'payment',
    metadata: {
      parcelId : paymentInfo.parcelId,
      parcelName: paymentInfo.parcelName
    },
    customer_email: paymentInfo.senderEmail,
    success_url: `${process.env.SITE_DOMAIN_FOND}/dashboard/payment-success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${process.env.SITE_DOMAIN_FOND}/dashboard/payment-cancelled`,

      })
      res.send({ url: session.url})
    })

    // old payment api 
    app.post('/create-checkout-session', async(req, res) => {
      const paymentInfo = req.body;
      const amount = parseInt (paymentInfo.cost) * 100 ;
      const session = await stripe.checkout.sessions.create({
         line_items: [
      {
       
        price_data : {
        currency: 'USD',
         unit_amount: amount,
        product_data: {
          name: paymentInfo.parcelName
       
        }
        },
        quantity: 1,
      },
    ],
    customer_email: paymentInfo.senderEmail,
    mode: 'payment',
    metadata: {
      parcelId: paymentInfo.parcelId
    },
    success_url: `${process.env.SITE_DOMAIN}/dashboard/payment-success`,
    cancel_url: `${process.env.SITE_DOMAIN}/dashboard/payment-cancelled`,

      })
      console.log(session)
      res.send({ url: session.url })
      
    })

    // payment ckeck and update
    app.patch('/payment-success', async (req, res) => {
      const sessionId = req.query.session_id;
      //console.log('session id',sessionId);
      const session  = await stripe.checkout.sessions.retrieve(sessionId)
      console.log('session retrieve', session);

      const trackingId =  generateTrackingId()

      if(session.payment_status === 'paid'){
        const id = session.metadata.parcelId;
         const query ={ _id: new ObjectId(id)};
         const update = {
          $set: {
            paymentStatus: 'paid',
            trackingId: trackingId,
          }
         }
         const result = await parcelCollection.updateOne(query, update);

         const payment = {
            amount: session.amount_total/100,
            currency: session.currency,
            customerEmail: session.customer_email,
            parcelId: session.metadata.parcelId,
            parcelName: session.metadata.parcelName,
            transactionId: session.payment_intent,
            paymentStatus: session.payment_status,
            paidAt: new Date(),
            
         }
          
         if(session.payment_status === 'paid'){
           const paymentResult = await parcelCollection.insertOne(payment);

           res.send({success : true,
             modifyParcel: result, 
             trackingId: trackingId,
             transactionId: session.payment_intent,
             paymentInfo: paymentResult})
         } 

      }
    
      res.send({success: false})
      

    })


    // Send a ping to confirm a successful connection
    await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");
  } finally {
    // Ensures that the client will close when you finish/error
  //  await client.close();
  }
}
run().catch(console.dir);


app.get('/', (req, res) => {
  res.send('Zap is shipting')
})

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`)
})
