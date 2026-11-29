const mongoose = require('mongoose');

// Histórico de análises do PlantGuard AI
const AnalysisSchema = new mongoose.Schema(
    {
        ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        farmId: { type: mongoose.Schema.Types.ObjectId, ref: 'Farm' },
        plantType: { type: String },
        diagnosis: { type: String },
        confidence: { type: Number },
        predictions: [{ class: String, confidence: Number, _id: false }],
        modelVersion: { type: String },
        location: { lat: Number, lon: Number },
        notes: { type: String },
    },
    { timestamps: true }
);

module.exports = mongoose.model('Analysis', AnalysisSchema);
