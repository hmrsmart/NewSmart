//    var hostUrl = 'https://services.syncfusion.com/js/production/api/orders';
//    var data = new ej.data.DataManager({
//        url: hostUrl,
//        adaptor: new ej.data.WebApiAdaptor(),
//        crossDomain: true
//    });
//    var grid = new ej.grids.Grid({
//        dataSource: data,
//        allowPaging: true,
//        columns: [
//            { field: 'OrderID', headerText: 'Order ID', width: 130, textAlign: 'Right' },
//            { field: 'CustomerID', headerText: 'Customer ID', width: 170 },
//            { field: 'EmployeeID', headerText: 'Employee ID', width: 135, textAlign: 'Right' },
//            { field: 'Freight', headerText: 'Freight', width: 160, textAlign: 'Right', format: 'C2' },
//            { field: 'ShipCountry', headerText: 'Ship Country', width: 150, textAlign: 'Center' },
//        ]
//    });
//

var data = new ej.data.DataManager({
    url: 'api/graphql',
    adaptor: new ej.data.GraphQLAdaptor({
        response: {
            result: 'empInfos.nodes',
            count: 'empInfos.totalCount'
        },
    offline: true,
        query: `query {
  empInfos {
    nodes {
      id
      address
      birthDat
      empNam
      empId
      empNo
      username
    }
    totalCount
  }
}`,
    getMutation: function (action) {
            if (action === 'insert') {
            vals1 = grid.editModule.editModule.args.data;
                return `mutation {
  createEmpInfo(
    input: { empInfo: {empNo:${vals1.empNo}, empId:"${vals1.empId}", empNam:"${vals1.empNam}", username:"${vals1.username}", address:"${vals1.address}", birthDat:"${vals1.birthDat}"}})
  {
    clientMutationId
  }
}`;
            }
            if (action === 'update') {
            vals1 = grid.editModule.editModule.args.data;
                return `mutation {
  updateEmpInfo(
    input: {patch: {empNo:${vals1.empNo}, empId:"${vals1.empId}", empNam:"${vals1.empNam}", username:"${vals1.username}", address:"${vals1.address}", birthDat:"${vals1.birthDat}"}, id:${vals1.id}}
  )
  {
    clientMutationId
  }
}`;
            } else {
            console.log(value)
//                return `mutation Remove($key: ID!, $keyColumn: String, $value: OrderInput){
//                    deleteOrder(key: $key, keyColumn: $keyColumn, value: $value) {
//                                OrderID, CustomerID, EmployeeID, ShipCity, ShipCountry
//                            }
//                            }`;
            }
        }
    })
})

//console.log(data)
ej.grids.Grid.Inject(ej.grids.Page);
    var grid = new ej.grids.Grid({
        dataSource: data,
        allowPaging: true,
        height: 365,
    editSettings: { allowEditing: true, allowAdding: true, allowDeleting: true, mode: 'Normal', newRowPosition: 'Top' },
        columns: [
            { field: 'id', headerText: 'Order ID', width: 120, textAlign: 'Right' },
            { field: 'empNam', headerText: 'Customer Name', width: 150 },
            { field: 'birthDat', headerText: 'Order Date', width: 135, format: 'yMd', textAlign: 'Right' },
            { field: 'empId', width: 120, textAlign: 'Right' },
            { field: 'empNo', headerText: 'Shipped Date', width: 140, textAlign: 'Right' },
            { field: 'username', headerText: 'Customer Name', width: 150 },
            { field: 'address', headerText: 'Ship Country', width: 150 }
        ],
        pageSettings: { pageCount: 4, pageSizes: true }
    });

grid.appendTo('#Grid');
