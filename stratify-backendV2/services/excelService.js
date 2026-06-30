const XLSX = require("xlsx");

exports.parseExcel = (filePath) => {

    const workbook = XLSX.readFile(filePath);

    const firstSheet = workbook.Sheets[workbook.SheetNames[0]];

    const json = XLSX.utils.sheet_to_json(firstSheet);

    return {

        rowCount: json.length,

        columnCount:
            json.length > 0
                ? Object.keys(json[0]).length
                : 0,

        sheetNames: workbook.SheetNames,

        preview: json.slice(0, 10),

    };

};