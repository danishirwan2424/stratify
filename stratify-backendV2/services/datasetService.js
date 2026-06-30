const path = require("path");

const { parseExcel } = require("./excelService");
const { parseCSV } = require("./csvService");

exports.parseDataset = (filePath) => {

    const extension = path.extname(filePath).toLowerCase();

    switch (extension) {

        case ".xlsx":
        case ".xls":
            return parseExcel(filePath);

        case ".csv":
            return parseCSV(filePath);

        default:
            throw new Error("Unsupported dataset type.");

    }

};