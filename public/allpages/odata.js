var grid = new ej.grids.Grid({
   // dataSource: data,
   allowPaging: true,
       // allowGrouping: true,
        allowSorting: true,
        enableRtl: true,
        allowReordering: true,
        editSettings: { allowEditing: true, allowAdding: true, allowDeleting: false, mode: 'Normal', newRowPosition:'Top' },
        allowFiltering: true,
        //height: 600,
enableAdaptiveUI: true,
toolbar: ['Add', 'Edit', 'Delete', 'Update', 'Cancel', 'Search'],
enableRtl: true,
        filterSettings: { type: 'Menu' },
    columns: [
                { field: 'emp_no', headerText: 'رقم الموظف', textAlign: 'Right', width: 120, type: 'number' },
              { field: 'emp_nam', headerText: 'اسم الموظف', textAlign: 'Right', width: 120, type: 'string' },
                { field: 'address', width: 140, headerText: 'العنوان', type: 'string' },
                { field: 'degree', headerText: 'الدرجة', textAlign: 'Right', width: 120, format: 'string' },
                { field: 'mobile', headerText: 'رقم التلفون', textAlign: 'Right', width: 120, format: 'string' },
                { field: 'mobile', headerText: 'رقم التلفون', width: 140, format: 'yMd' }
    ]
});
                                            //  grid.dataSource = (data);
// dataSource: data,
grid.appendTo('#Grid');
//});
$.ajax({
                                              //async: true,
                                              url: 'api/get-data',
                                              type: 'POST',        
                                              data: { "tbl" : 3 },
                                              
                                              success: function(arr) {
                                              var data = (arr); 
                                              grid.dataSource = data;
 },
                                      		
                                              error: function(e){  
                                                   console.log("You should login!"); 
                                              }
})

