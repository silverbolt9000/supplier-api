// controllers/FarmController.js
const Farm = require('../models/IFarm');

exports.createFarm = async (req, res) => {
    try {
        const existingFarm = await Farm.findOne();
        if (existingFarm) {
            return res.status(400).json({ message: 'Já existe uma fazenda cadastrada.' });
        }

        const newFarm = new Farm(req.body);
        await newFarm.save();
        res.status(201).json(newFarm);
    } catch (error) {
        console.error("Erro ao criar fazenda:", error); // log detalhado
        return res.status(500).json({
            message: 'Erro ao criar fazenda',
            error: error.message || error
        });
    }

};

exports.getFarm = async (req, res) => {
    try {
        const farm = await Farm.findOne();
        if (!farm) {
            return res.status(404).json({ message: 'Nenhuma fazenda registrada.' });
        }
        res.status(200).json(farm);
    } catch (error) {
        res.status(500).json({ message: 'Erro ao buscar fazenda', error });
    }
};

exports.updateFarm = async (req, res) => {
    try {
        const farm = await Farm.findOneAndUpdate({}, req.body, { new: true });
        if (!farm) {
            return res.status(404).json({ message: 'Nenhuma fazenda encontrada para atualizar.' });
        }
        res.status(200).json(farm);
    } catch (error) {
        res.status(500).json({ message: 'Erro ao atualizar fazenda', error });
    }
};
