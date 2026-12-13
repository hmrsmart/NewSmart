      // Initialize DocumentEditor component.
 //     var documenteditor = new ej.documenteditor.DocumentEditor({ height: '370px', isReadOnly: false });

 //     documenteditor.acceptTab = true;
      //Enable all the build in modules.
 //     documenteditor.enableAllModules();
  // Initialize DocumentEditorContainer component.
  var documenteditorContainer = new ej.documenteditor.DocumentEditorContainer({ enableToolbar: true, enableWordExport: true, height: '590px'});
  //var documenteditor = new ej.documenteditor.DocumentEditor({ isReadOnly: false, enableToolbar: true, height: '590px' });
  ej.documenteditor.DocumentEditorContainer.Inject(ej.documenteditor.Toolbar, ej.documenteditor.WordExport);
  //documenteditor.enableAllModules();
//documenteditor.acceptTab = true;
//documenteditor.Inject(ej.Toolbar);
// ej.documenteditor.enableAllModules();
//ej.documenteditor.selection.paragraphFormat.bidi = true; 
  //ej.documenteditorContainer.serviceUrl = 'https://ej2services.syncfusion.com/production/web-services/api/documenteditor/';
  //DocumentEditorContainer control rendering starts
  documenteditorContainer.appendTo('#DocumentEditor');